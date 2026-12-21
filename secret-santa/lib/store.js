// Хранилище комнат: Upstash Redis (Vercel Marketplace) или память процесса для локального запуска.
const TTL = 60 * 60 * 24 * 45; // комната живёт 45 дней
const MAX = 4;

const k = (room, s) => `ss2:${room}:${s}`; // ss2: новый формат (зашифрованные пары)

// Атомарное добавление игрока: проверяем жеребьёвку, занятость имени и лимит мест.
const JOIN_LUA = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return 'OK' end
  return 'DRAWN'
end
local all = redis.call('HGETALL', KEYS[1])
for i = 1, #all, 2 do
  local nm = string.match(all[i + 1], '^[^|]*|([^|]*)|')
  if all[i] ~= ARGV[1] and nm == ARGV[3] then return 'TAKEN' end
end
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 and redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[4]) then
  return 'FULL'
end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[5]))
return 'OK'
`;

const LEAVE_LUA = `
if redis.call('EXISTS', KEYS[2]) == 1 then return 'DRAWN' end
redis.call('HDEL', KEYS[1], ARGV[1])
return 'OK'
`;

// Ищем настройки базы под любыми именами, которые создаёт Vercel:
// KV_REST_API_URL, UPSTASH_REDIS_REST_URL, с любым префиксом (STORAGE_KV_REST_API_URL и т.п.) — это REST Upstash;
// REDIS_URL / *_REDIS_URL (redis:// или rediss://) — обычное TCP-подключение (Upstash или Redis Cloud).
function redisConfig() {
  const env = process.env;
  const keys = Object.keys(env).filter((k) => env[k]);
  const urlKey = ['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL'].find((k) => env[k]) || keys.find((k) => /(KV_REST_API_URL|REDIS_REST_URL)$/.test(k));
  if (urlKey) {
    const tokKey = [urlKey.replace(/URL$/, 'TOKEN')].find((k) => env[k]) || keys.find((k) => /(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/.test(k) && !/READ_ONLY/.test(k));
    if (tokKey) return { kind: 'rest', url: env[urlKey].replace(/\/$/, ''), token: env[tokKey] };
  }
  const tcpKey = ['REDIS_URL', 'KV_URL'].find((k) => env[k] && /^rediss?:/.test(env[k])) || keys.find((k) => /(REDIS_URL|KV_URL)$/.test(k) && /^rediss?:/.test(env[k]));
  if (tcpKey) return { kind: 'tcp', url: env[tcpKey] };
  return null;
}
// имена (не значения!) переменных, похожих на базу — чтобы подсказать, что не так
function envHint() {
  return Object.keys(process.env).filter((k) => /REDIS|KV_|UPSTASH|STORAGE/.test(k)).sort();
}

// TCP-клиент (пакет redis) — один на процесс, переиспользуется между запросами
function tcpPipe(url) {
  let clientP = globalThis.__ssRedis;
  if (!clientP) {
    const { createClient } = require('redis');
    const c = createClient({ url, socket: { connectTimeout: 5000, reconnectStrategy: (n) => (n > 3 ? false : 200) } });
    c.on('error', () => {});
    clientP = globalThis.__ssRedis = c.connect().then(() => c).catch((e) => { globalThis.__ssRedis = null; throw e; });
  }
  return async (cmds) => {
    const c = await clientP;
    return Promise.all(cmds.map((cmd) => c.sendCommand(cmd.map(String))));
  };
}

function pairs(flat) {
  const o = {};
  for (let i = 0; i + 1 < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1];
  return o;
}

function redisStore(cfg) {
  const pipe = cfg.kind === 'tcp' ? tcpPipe(cfg.url) : restPipe;
  async function restPipe(cmds) {
    const r = await fetch(cfg.url + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds.map((c) => c.map(String))),
    });
    if (!r.ok) throw new Error('Redis HTTP ' + r.status);
    const out = await r.json();
    return out.map((x) => {
      if (x.error) throw new Error(x.error);
      return x.result;
    });
  }
  return {
    kind: 'redis',
    async state(room) {
      const [p, d, rv] = await pipe([
        ['HGETALL', k(room, 'p')],
        ['GET', k(room, 'd')],
        ['HGETALL', k(room, 'r')],
      ]);
      return { players: pairs(p), draw: d ? JSON.parse(d) : null, revealed: pairs(rv) };
    },
    async join(room, id, value, name) {
      const [r] = await pipe([['EVAL', JOIN_LUA, 2, k(room, 'p'), k(room, 'd'), id, value, name, MAX, TTL]]);
      return r;
    },
    async leave(room, id) {
      const [r] = await pipe([['EVAL', LEAVE_LUA, 2, k(room, 'p'), k(room, 'd'), id]]);
      return r;
    },
    async setDrawNX(room, json) {
      await pipe([['SET', k(room, 'd'), json, 'NX', 'EX', TTL]]);
    },
    async reveal(room, id) {
      await pipe([
        ['HSET', k(room, 'r'), id, '1'],
        ['EXPIRE', k(room, 'r'), TTL],
      ]);
    },
    async reset(room) {
      await pipe([['DEL', k(room, 'p'), k(room, 'd'), k(room, 'r')]]);
    },
  };
}

// Память процесса: только для локальной разработки (на Vercel не переживает перезапуск).
function memoryStore() {
  const rooms = (globalThis.__ssRooms = globalThis.__ssRooms || new Map());
  const get = (room) => {
    if (!rooms.has(room)) rooms.set(room, { players: {}, draw: null, revealed: {} });
    return rooms.get(room);
  };
  return {
    kind: 'memory',
    async state(room) {
      const r = get(room);
      return { players: { ...r.players }, draw: r.draw ? JSON.parse(r.draw) : null, revealed: { ...r.revealed } };
    },
    async join(room, id, value, name) {
      const r = get(room);
      if (r.draw) return r.players[id] ? 'OK' : 'DRAWN';
      for (const [pid, v] of Object.entries(r.players)) {
        if (pid !== id && v.split('|')[1] === name) return 'TAKEN';
      }
      if (!r.players[id] && Object.keys(r.players).length >= MAX) return 'FULL';
      r.players[id] = value;
      return 'OK';
    },
    async leave(room, id) {
      const r = get(room);
      if (r.draw) return 'DRAWN';
      delete r.players[id];
      return 'OK';
    },
    async setDrawNX(room, json) {
      const r = get(room);
      if (!r.draw) r.draw = json;
    },
    async reveal(room, id) {
      get(room).revealed[id] = '1';
    },
    async reset(room) {
      rooms.delete(room);
    },
  };
}

function getStore() {
  const cfg = redisConfig();
  return cfg ? redisStore(cfg) : memoryStore();
}

module.exports = { getStore, MAX, envHint };
