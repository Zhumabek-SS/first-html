const crypto = require('crypto');
const { getStore, MAX, envHint } = require('../lib/store');

const ROOM_RE = /^[a-z0-9-]{1,32}$/;
const ID_RE = /^[A-Za-z0-9-]{16,64}$/;
const NAME_RE = /^[\p{L}][\p{L}\p{N} .'-]{1,19}$/u;

function send(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

// Случайная перестановка без неподвижных точек: никто не дарит сам себе.
function derange(ids) {
  const n = ids.length;
  let p;
  do {
    p = ids.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
  } while (p.some((v, i) => v === i));
  return p;
}

// ---------- секретность пар: даже владелец базы не может их подсмотреть ----------
// В базе игрок хранится под хешем своего токена устройства (сам токен есть только на его телефоне).
// Из токена выводится пара ключей X25519; в базу кладём только публичный ключ.
// Кому кто достался, шифруется публичным ключом игрока, и расшифровать это можно
// только по запросу с его телефона. В базе — только хеши, публичные ключи и шифротекст.
const hid = (id) => crypto.createHash('sha256').update('ss2|' + id).digest('hex').slice(0, 40);
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');
function privKey(id) {
  const seed = crypto.createHmac('sha256', 'ss2-key').update(id).digest();
  return crypto.createPrivateKey({ key: Buffer.concat([PKCS8_X25519, seed]), format: 'der', type: 'pkcs8' });
}
const pubOf = (id) => crypto.createPublicKey(privKey(id)).export({ type: 'spki', format: 'der' }).toString('base64');
function seal(pubB64, text) {
  const eph = crypto.generateKeyPairSync('x25519');
  const pub = crypto.createPublicKey({ key: Buffer.from(pubB64, 'base64'), format: 'der', type: 'spki' });
  const key = crypto.createHash('sha256').update(crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: pub })).digest();
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  const ephPub = eph.publicKey.export({ type: 'spki', format: 'der' });
  return [ephPub, iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
}
function unseal(id, box) {
  const [ephPub, iv, tag, ct] = box.split('.').map((x) => Buffer.from(x, 'base64'));
  const pub = crypto.createPublicKey({ key: ephPub, format: 'der', type: 'spki' });
  const key = crypto.createHash('sha256').update(crypto.diffieHellman({ privateKey: privKey(id), publicKey: pub })).digest();
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

function parsePlayers(raw) {
  return Object.entries(raw)
    .map(([id, v]) => {
      const [t, , name, pub] = v.split('|');
      return { id, t: Number(t), name, pub };
    })
    .sort((a, b) => a.t - b.t);
}

async function load(store, room) {
  let s = await store.state(room);
  let players = parsePlayers(s.players);
  if (!s.draw && players.length === MAX) {
    const p = derange(players);
    const draw = {};
    players.forEach((pl, i) => (draw[pl.id] = seal(pl.pub, players[p[i]].name)));
    await store.setDrawNX(room, JSON.stringify(draw));
    s = await store.state(room);
    players = parsePlayers(s.players);
  }
  return { players, draw: s.draw, revealed: s.revealed };
}

function view(room, s, id, store) {
  const me = s.players.find((p) => p.id === id);
  return {
    room,
    max: MAX,
    storage: store.kind,
    ...(store.kind === 'memory' ? { envHint: envHint() } : {}),
    players: s.players.map((p) => ({ name: p.name, me: p.id === id, revealed: !!s.revealed[p.id] })),
    joined: !!me,
    myName: me ? me.name : null,
    drawn: !!s.draw,
    iRevealed: !!(me && s.revealed[id]),
  };
}

module.exports = async function handler(req, res) {
  try {
    const store = getStore();
    const url = new URL(req.url, 'http://x');
    let room, id, body = {};
    if (req.method === 'GET') {
      room = url.searchParams.get('room');
      id = url.searchParams.get('id');
    } else if (req.method === 'POST') {
      body = await readBody(req);
      room = body.room;
      id = body.id;
    } else {
      return send(res, 405, { error: 'METHOD' });
    }
    if (!ROOM_RE.test(room || '')) return send(res, 400, { error: 'ROOM' });
    if (!ID_RE.test(id || '')) return send(res, 400, { error: 'ID' });
    const rawId = id;
    id = hid(rawId);

    if (req.method === 'GET') return send(res, 200, view(room, await load(store, room), id, store));

    const action = body.action;
    if (action === 'join') {
      const name = String(body.name || '').replace(/\s+/g, ' ').trim();
      if (!NAME_RE.test(name)) return send(res, 400, { error: 'NAME' });
      const norm = name.toLocaleUpperCase('ru').replace(/Ё/g, 'Е');
      const r = await store.join(room, id, `${Date.now()}|${norm}|${name}|${pubOf(rawId)}`, norm);
      if (r !== 'OK') return send(res, 409, { error: r });
      return send(res, 200, view(room, await load(store, room), id, store));
    }
    if (action === 'leave') {
      const r = await store.leave(room, id);
      if (r !== 'OK') return send(res, 409, { error: r });
      return send(res, 200, view(room, await load(store, room), id, store));
    }
    if (action === 'reveal') {
      const s = await load(store, room);
      if (!s.draw) return send(res, 409, { error: 'NOT_DRAWN' });
      const box = s.draw[id];
      if (!box) return send(res, 403, { error: 'NOT_PLAYER' });
      const target = unseal(rawId, box);
      await store.reveal(room, id);
      s.revealed[id] = '1';
      return send(res, 200, { ...view(room, s, id, store), target });
    }
    if (action === 'reset') {
      await store.reset(room);
      return send(res, 200, view(room, await load(store, room), id, store));
    }
    return send(res, 400, { error: 'ACTION' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'SERVER' });
  }
};
