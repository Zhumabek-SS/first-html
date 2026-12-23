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

// ---------- анонимный чат «Тайный Санта ↔ подопечный» ----------
// Когда санта заходит на сайт, сервер (только по его токену) узнаёт его подопечного и создаёт
// «тред»: случайный id + случайный ключ. Их копию шифруем ключом санты, другую — ключом
// подопечного, и кладём в разные ключи базы, имена которых — хеши. Подопечный получает
// сообщения с пометкой «Тайный Санта», но ни имени, ни хеша санты ему не отдаётся.
// Сообщения в базе — AES-GCM шифротекст ключом треда.
const TEXT_MAX = 500;
const PIN_RE = /^\d{4,8}$/;
const DEFAULT_PIN = '0000';
const pinKey = (pin, salt) => crypto.scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 });
const dkOf = (s) => crypto.createHash('sha256').update(drawKey(s)).digest('hex').slice(0, 12);
const CK = {
  o: (dk, h) => `c:${dk}:o:${h}`, // ящик санты (ключ — хеш санты)
  i: (dk, h) => `c:${dk}:i:${h}`, // ящик подопечного (ключ — хеш подопечного)
  m: (dk, t) => `c:${dk}:m:${t}`, // сообщения треда
  p: (dk, h) => `c:${dk}:p:${h}`, // письма подопечного, написанные до того, как санта зашёл
  r: (dk, t, role) => `c:${dk}:r:${t}:${role}`, // когда сторона треда последний раз открывала чат
  t: (dk, h) => `c:${dk}:t:${h}`,
  b: (dk, h) => `c:${dk}:b:${h}`, // у игрока проблема с именем цели (NOKID / DUP) — чтобы подсказать, кто мешает // вычисленная цель игрока, который не проходил игру (зашифрована для него)
};
function enc(key, obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
}
function dec(key, str) {
  try {
    const [iv, tag, ct] = str.split('.').map((x) => Buffer.from(x, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  } catch (e) {
    return null;
  }
}
const pendKey = (dk, h) => crypto.createHmac('sha256', 'ss2-pend').update(dk + h).digest();
const openThread = (rawId, box) => {
  const j = JSON.parse(unseal(rawId, box));
  return { t: j.t, key: Buffer.from(j.k, 'base64'), kid: j.h };
};

// Перенести письма «до санты» в тред (атомарно забираем список, дублей не будет).
async function migratePending(store, room, dk, kidHid, th) {
  const items = await store.take(room, CK.p(dk, kidHid));
  const pk = pendKey(dk, kidHid);
  for (const it of items) {
    const m = dec(pk, it);
    if (m) await store.push(room, CK.m(dk, th.t), enc(th.key, m));
  }
}

// Возвращает { dk, kidName, toKid: тред где я санта, fromSanta: тред где я подопечный | null }.
async function chatCtx(store, room, s, id, rawId) {
  const me = s.players.find((p) => p.id === id);
  if (!me || (isPending(s, id) && !s.revealed[id])) return null; // сначала пройти игру
  const box = await myBox(store, room, s, id);
  if (!box) return null;
  const dk = dkOf(s);
  const kidName = unseal(rawId, box);
  let [oBox, iBox] = await store.getMany(room, [CK.o(dk, id), CK.i(dk, id)]);
  if (!oBox) {
    const kid = matchName(s.players.filter((p) => p.id !== id), kidName);
    if (!kid) { await store.put(room, CK.b(dk, id), 'NOKID'); return { err: 'NOKID' }; }
    const payload = JSON.stringify({ t: crypto.randomBytes(12).toString('hex'), k: crypto.randomBytes(32).toString('base64'), h: kid.id });
    oBox = await store.createThread(room, CK.o(dk, id), CK.i(dk, kid.id), seal(me.pub, payload), seal(kid.pub, JSON.stringify({ ...JSON.parse(payload), h: undefined })));
    if (oBox === 'DUP') { await store.put(room, CK.b(dk, id), 'DUP'); return { err: 'DUP' }; } // двое вписали одного и того же
  }
  const toKid = openThread(rawId, oBox);
  const fromSanta = iBox ? openThread(rawId, iBox) : null;
  // письма подопечного, отправленные раньше, чем появился тред
  const [pa, pb] = await store.lens(room, [CK.p(dk, toKid.kid), CK.p(dk, id)]);
  if (pa > 0) await migratePending(store, room, dk, toKid.kid, toKid);
  if (pb > 0 && fromSanta) await migratePending(store, room, dk, id, fromSanta);
  return { dk, kidName, toKid, fromSanta };
}

async function readMsgs(store, room, key, mine) {
  return (await store.range(room, key))
    .map((x) => dec(mine.key, x))
    .filter(Boolean)
    .map((m) => ({ me: m.r === mine.role, text: m.x, ts: m.ts }))
    .sort((a, b) => a.ts - b.ts);
}

// Отметки «прочитано»: когда собеседник последний раз открывал чат (только время, без имён).
async function markRead(store, room, c) {
  const now = String(Date.now());
  await store.put(room, CK.r(c.dk, c.toKid.t, 's'), now);
  if (c.fromSanta) await store.put(room, CK.r(c.dk, c.fromSanta.t, 'k'), now);
}
async function readState(store, room, c) {
  const [kid, santa] = await store.getMany(room, [CK.r(c.dk, c.toKid.t, 'k'), c.fromSanta ? CK.r(c.dk, c.fromSanta.t, 's') : CK.r(c.dk, 'none', 's')]);
  return { kid: Number(kid) || 0, santa: c.fromSanta ? Number(santa) || 0 : -1 };
}

async function chatView(store, room, c, id) {
  const kid = await readMsgs(store, room, CK.m(c.dk, c.toKid.t), { key: c.toKid.key, role: 's' });
  let santa;
  if (c.fromSanta) santa = await readMsgs(store, room, CK.m(c.dk, c.fromSanta.t), { key: c.fromSanta.key, role: 'k' });
  else {
    const pk = pendKey(c.dk, id);
    santa = (await store.range(room, CK.p(c.dk, id))).map((x) => dec(pk, x)).filter(Boolean).map((m) => ({ me: true, text: m.x, ts: m.ts }));
  }
  return { kid: { name: c.kidName, msgs: kid }, santa: { msgs: santa }, read: await readState(store, room, c) };
}

function parsePlayers(raw) {
  return Object.entries(raw)
    .map(([id, v]) => {
      const [t, norm, name, pub, tb] = v.split('|');
      return { id, t: Number(t), norm, name, pub, tb: tb || null };
    })
    .sort((a, b) => a.t - b.t);
}

// Сравнение имён без разницы латиница/кириллица и с прощением опечаток:
// Adilet = Адилет, «Адик» → Адилет (если общее начало из 3+ букв есть только у одного игрока).
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i' };
const latin = (n) => String(n).toLowerCase().split(' ')[0].split('').map((c) => (c in TR ? TR[c] : c)).join('')
  .replace(/[^a-z]/g, '').replace(/kh/g, 'h').replace(/y/g, 'i').replace(/j/g, 'zh').replace(/w/g, 'v').replace(/q/g, 'k').replace(/x/g, 'ks');
function matchName(cands, target) {
  const t = latin(target);
  if (!t) return null;
  const exact = cands.filter((p) => latin(p.name) === t);
  if (exact.length === 1) return exact[0];
  const pre = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  const scored = cands.map((p) => ({ p, n: pre(latin(p.name), t) })).sort((a, b) => b.n - a.n);
  if (scored.length && scored[0].n >= 3 && (scored.length < 2 || scored[1].n < scored[0].n)) return scored[0].p;
  return null;
}
const normName = (n) => String(n).replace(/\s+/g, ' ').trim().toLocaleUpperCase('ru').replace(/Ё/g, 'Е');
const isRestore = (s) => s.mode === 'restore';
const restoreFull = (s) => isRestore(s) && s.players.length === MAX && s.players.every((p) => p.tb);
// При восстановлении игрок, который не проходил игру, отмечается «X»: его цель сайт вычислит сам.
const UNKNOWN = 'X';
const isPending = (s, id) => !s.draw && restoreFull(s) && s.players.some((p) => p.id === id && p.tb === UNKNOWN);
// Зашифрованное «кого я жарю» для игрока: из жеребьёвки или (при восстановлении) из его же записи.
// Для «X»: у остальных уже есть треды чата (ящик «in» создаётся у каждого, кого кто-то жарит),
// значит, единственный игрок без такого ящика — тот, кого никто не жарит, то есть цель «X».
// Результат сразу шифруется ключом этого игрока; открыть его можно только с его телефона.
async function myBox(store, room, s, id, info = {}) {
  if (s.draw) return s.draw[id] || null;
  if (!restoreFull(s)) return null;
  const me = s.players.find((p) => p.id === id);
  if (!me) return null;
  if (me.tb !== UNKNOWN) return me.tb;
  const dk = dkOf(s);
  // одна общая запись на всех «не знающих» — чтобы их цели были согласованы между собой
  const [allRaw] = await store.getMany(room, [CK.t(dk, 'all')]);
  if (allRaw) return JSON.parse(allRaw)[id] || null;
  const known = s.players.filter((p) => p.tb !== UNKNOWN);
  const unknowns = s.players.filter((p) => p.tb === UNKNOWN);
  const n = known.length, m = s.players.length;
  const r = await store.getMany(room, [...known.map((o) => CK.o(dk, o.id)), ...s.players.map((o) => CK.i(dk, o.id)), ...known.map((o) => CK.b(dk, o.id))]);
  // что мешает (только имена и причина — без пар «кто кого»)
  info.total = n;
  info.ready = known.filter((o, i) => r[i]).length;
  info.unknown = [];
  info.bad = known.filter((o, i) => !r[i] && r[n + m + i]).map((o) => o.name);
  info.away = known.filter((o, i) => !r[i] && !r[n + m + i]).map((o) => o.name);
  if (info.ready < n) return null;
  // кого ещё никто не жарит — их и раздаём «не знающим» (никто не жарит сам себя)
  const free = s.players.filter((o, i) => !r[n + i]);
  if (free.length !== unknowns.length) { info.mismatch = true; return null; }
  const perms = [];
  const walk = (i, used, acc) => {
    if (i === unknowns.length) return perms.push([...acc]);
    free.forEach((f, j) => { if (!used[j] && f.id !== unknowns[i].id) { used[j] = true; acc.push(f); walk(i + 1, used, acc); acc.pop(); used[j] = false; } });
  };
  walk(0, [], []);
  if (!perms.length) { info.mismatch = true; return null; }
  const pick = perms[crypto.randomInt(perms.length)];
  const all = {};
  unknowns.forEach((u, i) => (all[u.id] = seal(u.pub, pick[i].name)));
  const saved = await store.setNX(room, CK.t(dk, 'all'), JSON.stringify(all));
  return JSON.parse(saved)[id] || null;
}
const drawKey = (s) => (s.draw ? JSON.stringify(s.draw) : 'r:' + s.players.map((p) => p.tb).join(','));

async function load(store, room) {
  let s = await store.state(room);
  let players = parsePlayers(s.players);
  if (!s.draw && players.length === MAX && s.mode !== 'restore') {
    const p = derange(players);
    const draw = {};
    players.forEach((pl, i) => (draw[pl.id] = seal(pl.pub, players[p[i]].name)));
    await store.setDrawNX(room, JSON.stringify(draw));
    s = await store.state(room);
    players = parsePlayers(s.players);
  }
  return { players, draw: s.draw, revealed: s.revealed, mode: s.mode };
}

function view(room, s, id, store) {
  const me = s.players.find((p) => p.id === id);
  return {
    room,
    max: MAX,
    storage: store.kind,
    ...(store.kind === 'memory' ? { envHint: envHint() } : {}),
    players: s.players.map((p) => ({ name: p.name, me: p.id === id, revealed: !!s.revealed[p.id] || isRestore(s) })),
    joined: !!me,
    myName: me ? me.name : null,
    drawn: !!s.draw || restoreFull(s),
    iRevealed: !!(me && (s.revealed[id] || (restoreFull(s) && !isPending(s, id)))),
    ...(isRestore(s) ? { restore: true } : {}),
    ...(me && s.pins ? { hasPin: !!s.pins[id] } : {}),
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

    if (req.method === 'GET') {
      const s = await load(store, room);
      if (s.players.some((p) => p.id === id)) {
        // по просьбе организатора: у всех PIN по умолчанию 0000 (ставится при первом заходе с устройства игрока)
        if (!(await store.getMany(room, ['k:' + id]))[0]) {
          const salt = crypto.randomBytes(16);
          await store.put(room, 'k:' + id, salt.toString('base64') + '|' + enc(pinKey(DEFAULT_PIN, salt), { id: rawId }));
        }
        s.pins = { [id]: true };
      }
      // кто не проходил игру — цель показывается сразу, как только её можно вычислить (без игры)
      let info = null;
      if (isPending(s, id) && !s.revealed[id]) {
        info = {};
        if (await myBox(store, room, s, id, info)) { await store.reveal(room, id); s.revealed[id] = '1'; info = null; }
      }
      const v = view(room, s, id, store);
      if (info) v.waitOthers = { ready: 0, total: MAX - 1, ...info };
      const c = await chatCtx(store, room, s, id, rawId);
      if (c && c.err) v.chatErr = c.err;
      else if (c) {
        const keys = [CK.m(c.dk, c.toKid.t), c.fromSanta ? CK.m(c.dk, c.fromSanta.t) : CK.p(c.dk, id)];
        const [a, b] = await store.lens(room, keys);
        v.chat = { kid: a, santa: b, id: c.dk, read: await readState(store, room, c) };
      }
      return send(res, 200, v);
    }

    const action = body.action;
    if (action === 'join') {
      const name = String(body.name || '').replace(/\s+/g, ' ').trim();
      if (!NAME_RE.test(name)) return send(res, 400, { error: 'NAME' });
      const norm = normName(name);
      let tb = '';
      if (body.unknown === true) {
        // при восстановлении: «я не проходил игру» — цель вычислится, когда остальные зайдут
        const m = await store.setRestore(room);
        if (m !== 'OK') return send(res, 409, { error: m });
        tb = '|' + UNKNOWN;
      } else if (body.target !== undefined) {
        // восстановление прошлой игры: игрок сам вписывает, кого жарил (видел это на экране)
        const target = String(body.target || '').replace(/\s+/g, ' ').trim();
        if (!NAME_RE.test(target)) return send(res, 400, { error: 'TARGET' });
        if (normName(target) === norm || latin(target) === latin(name)) return send(res, 400, { error: 'SELF' });
        const m = await store.setRestore(room);
        if (m !== 'OK') return send(res, 409, { error: m });
        tb = '|' + seal(pubOf(rawId), target);
      } else if ((await store.state(room)).mode === 'restore') return send(res, 400, { error: 'TARGET' });
      const r = await store.join(room, id, `${Date.now()}|${norm}|${name}|${pubOf(rawId)}${tb}`, norm);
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
      if (!s.draw && !restoreFull(s)) return send(res, 409, { error: 'NOT_DRAWN' });
      if (!s.players.some((p) => p.id === id)) return send(res, 403, { error: 'NOT_PLAYER' });
      const box = await myBox(store, room, s, id);
      if (!box) return send(res, 409, { error: 'WAIT' });
      const target = unseal(rawId, box);
      if (s.draw || isPending(s, id)) await store.reveal(room, id);
      s.revealed[id] = '1';
      const extra = {};
      if (!s.draw && !isPending(s, id) && !matchName(s.players.filter((p) => p.id !== id), target)) extra.targetBad = true;
      return send(res, 200, { ...view(room, s, id, store), target, ...extra });
    }
    // ---------- вход с любого устройства: имя + PIN ----------
    // Ключ устройства игрока хранится зашифрованным ключом из его PIN (scrypt). Проверка — только на
    // сервере, после 5 неверных PIN вход для этого имени закрывается на 15 минут.
    if (action === 'setpin') {
      const pin = String(body.pin || '');
      if (!PIN_RE.test(pin)) return send(res, 400, { error: 'PIN' });
      const s = await load(store, room);
      if (!s.players.some((p) => p.id === id)) return send(res, 403, { error: 'NOT_PLAYER' });
      const salt = crypto.randomBytes(16);
      await store.put(room, 'k:' + id, salt.toString('base64') + '|' + enc(pinKey(pin, salt), { id: rawId }));
      return send(res, 200, { ...view(room, s, id, store), hasPin: true });
    }
    if (action === 'login') {
      const s = await load(store, room);
      const pl = s.players.find((p) => p.norm === normName(body.name || ''));
      if (!pl) return send(res, 404, { error: 'NO_NAME' });
      const fails = Number((await store.getMany(room, ['f:' + pl.id]))[0] || 0);
      if (fails >= 5) return send(res, 429, { error: 'LOCKED' });
      const [rec] = await store.getMany(room, ['k:' + pl.id]);
      if (!rec) return send(res, 409, { error: 'NO_PIN' });
      const pin = String(body.pin || '');
      const [salt, box] = rec.split('|');
      const d = PIN_RE.test(pin) ? dec(pinKey(pin, Buffer.from(salt, 'base64')), box) : null;
      if (!d || hid(d.id) !== pl.id) {
        await store.incr(room, 'f:' + pl.id, 15 * 60);
        return send(res, 403, { error: 'BAD_PIN' });
      }
      await store.del(room, 'f:' + pl.id);
      return send(res, 200, { id: d.id });
    }
    if (action === 'find') {
      const list = (await store.findRooms(id)).sort((a, b) => b.t - a.t).map((x) => x.room);
      return send(res, 200, { rooms: list });
    }
    if (action === 'chat' || action === 'send') {
      const s = await load(store, room);
      const c = await chatCtx(store, room, s, id, rawId);
      if (!c) return send(res, 409, { error: 'NO_CHAT' });
      if (c.err) return send(res, 409, { error: c.err });
      if (action === 'send') {
        const text = String(body.text || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, TEXT_MAX);
        if (!text) return send(res, 400, { error: 'TEXT' });
        const ts = Date.now();
        if (body.to === 'kid') await store.push(room, CK.m(c.dk, c.toKid.t), enc(c.toKid.key, { r: 's', x: text, ts }));
        else if (body.to === 'santa') {
          if (c.fromSanta) await store.push(room, CK.m(c.dk, c.fromSanta.t), enc(c.fromSanta.key, { r: 'k', x: text, ts }));
          else await store.push(room, CK.p(c.dk, id), enc(pendKey(c.dk, id), { r: 'k', x: text, ts }));
        } else return send(res, 400, { error: 'TO' });
      }
      await markRead(store, room, c);
      return send(res, 200, await chatView(store, room, c, id));
    }
    if (action === 'reset') {
      // сбросить может только участник комнаты (чужие по ссылке не сотрут чужую игру)
      const s0 = await load(store, room);
      if (s0.players.length && !s0.players.some((p) => p.id === id)) return send(res, 403, { error: 'NOT_PLAYER' });
      await store.reset(room);
      return send(res, 200, view(room, await load(store, room), id, store));
    }
    return send(res, 400, { error: 'ACTION' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'SERVER' });
  }
};
