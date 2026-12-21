const crypto = require('crypto');
const { getStore, MAX } = require('../lib/store');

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

function parsePlayers(raw) {
  return Object.entries(raw)
    .map(([id, v]) => {
      const [t, , name] = v.split('|');
      return { id, t: Number(t), name };
    })
    .sort((a, b) => a.t - b.t);
}

async function load(store, room) {
  let s = await store.state(room);
  let players = parsePlayers(s.players);
  if (!s.draw && players.length === MAX) {
    const p = derange(players);
    const draw = {};
    players.forEach((pl, i) => (draw[pl.id] = players[p[i]].name));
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

    if (req.method === 'GET') return send(res, 200, view(room, await load(store, room), id, store));

    const action = body.action;
    if (action === 'join') {
      const name = String(body.name || '').replace(/\s+/g, ' ').trim();
      if (!NAME_RE.test(name)) return send(res, 400, { error: 'NAME' });
      const norm = name.toLocaleUpperCase('ru').replace(/Ё/g, 'Е');
      const r = await store.join(room, id, `${Date.now()}|${norm}|${name}`, norm);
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
      const target = s.draw[id];
      if (!target) return send(res, 403, { error: 'NOT_PLAYER' });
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
