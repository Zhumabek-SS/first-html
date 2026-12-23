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

// Режим «восстановление прошлой игры»: включается только в пустой комнате (или уже включён).
const RESTORE_LUA = `
if redis.call('GET', KEYS[2]) == 'restore' then return 'OK' end
if redis.call('HLEN', KEYS[1]) > 0 or redis.call('EXISTS', KEYS[3]) == 1 then return 'NOT_RESTORE' end
redis.call('SET', KEYS[2], 'restore', 'EX', tonumber(ARGV[1]))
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
// ---------- анонимный чат ----------
// Ключи чата — отдельные строки/списки с именами из хешей и случайных id (без общих хешей и
// множеств, где порядок вставки мог бы выдать, кто с кем связан). Срок жизни всех ключей
// выравнивается по ключу жеребьёвки: по TTL тоже не сопоставить пары.
// KEYS[1] = ящик санты, KEYS[2] = ящик подопечного, KEYS[3] = жеребьёвка.
const CREATE_THREAD_LUA = `
local cur = redis.call('GET', KEYS[1])
if cur then return cur end
if redis.call('EXISTS', KEYS[2]) == 1 then return 'DUP' end
local ttl = redis.call('TTL', KEYS[3])
if ttl < 60 then ttl = tonumber(ARGV[3]) end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ttl)
redis.call('SET', KEYS[2], ARGV[2], 'EX', ttl)
return ARGV[1]
`;
const PUSH_LUA = `
redis.call('RPUSH', KEYS[1], ARGV[1])
redis.call('LTRIM', KEYS[1], -tonumber(ARGV[2]), -1)
local ttl = redis.call('TTL', KEYS[2])
if ttl < 60 then ttl = tonumber(ARGV[3]) end
redis.call('EXPIRE', KEYS[1], ttl)
return redis.call('LLEN', KEYS[1])
`;
const SETNX_LUA = `
local cur = redis.call('GET', KEYS[1])
if cur then return cur end
local ttl = redis.call('TTL', KEYS[2])
if ttl < 60 then ttl = tonumber(ARGV[2]) end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ttl)
return ARGV[1]
`;
const PUT_LUA = `
local ttl = redis.call('TTL', KEYS[2])
if ttl < 60 then ttl = tonumber(ARGV[2]) end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ttl)
return 'OK'
`;
const TAKE_LUA = `
local v = redis.call('LRANGE', KEYS[1], 0, -1)
redis.call('DEL', KEYS[1])
return v
`;
const MSG_MAX = 300;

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
      const [p, d, rv, m] = await pipe([
        ['HGETALL', k(room, 'p')],
        ['GET', k(room, 'd')],
        ['HGETALL', k(room, 'r')],
        ['GET', k(room, 'm')],
      ]);
      return { players: pairs(p), draw: d ? JSON.parse(d) : null, revealed: pairs(rv), mode: m || null };
    },
    async setRestore(room) {
      const [r] = await pipe([['EVAL', RESTORE_LUA, 3, k(room, 'p'), k(room, 'm'), k(room, 'd'), TTL]]);
      return r;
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
    // Старые ключи чата после сброса не нужны: у новой жеребьёвки новое пространство имён,
    // а прежние ключи сами истекут вместе со сроком комнаты.
    async reset(room) {
      await pipe([['DEL', k(room, 'p'), k(room, 'd'), k(room, 'r'), k(room, 'm')]]);
    },
    // В каких комнатах записано это устройство (по хешу токена) — чтобы вернуть «потерянную» комнату.
    async findRooms(id) {
      const rooms = [];
      let cur = '0', guard = 0;
      do {
        const [r] = await pipe([['SCAN', cur, 'MATCH', 'ss2:*:p', 'COUNT', 1000]]);
        cur = String(r[0]);
        for (const key of r[1]) rooms.push(key.slice(4, -2));
      } while (cur !== '0' && ++guard < 50);
      if (!rooms.length) return [];
      const has = await pipe(rooms.map((room) => ['HGET', k(room, 'p'), id]));
      return rooms.map((room, i) => (has[i] ? { room, t: Number(String(has[i]).split('|')[0]) } : null)).filter(Boolean);
    },
    async getMany(room, keys) {
      return pipe(keys.map((key) => ['GET', k(room, key)]));
    },
    async createThread(room, oKey, iKey, oVal, iVal) {
      const [r] = await pipe([['EVAL', CREATE_THREAD_LUA, 3, k(room, oKey), k(room, iKey), k(room, 'd'), oVal, iVal, TTL]]);
      return r;
    },
    async incr(room, key, ttl) {
      const [n] = await pipe([['INCR', k(room, key)], ['EXPIRE', k(room, key), ttl]]);
      return Number(n);
    },
    async del(room, key) {
      await pipe([['DEL', k(room, key)]]);
    },
    async put(room, key, val) {
      await pipe([['EVAL', PUT_LUA, 2, k(room, key), k(room, 'p'), val, TTL]]);
    },
    async setNX(room, key, val) {
      const [r] = await pipe([['EVAL', SETNX_LUA, 2, k(room, key), k(room, 'p'), val, TTL]]);
      return r;
    },
    async push(room, key, val) {
      await pipe([['EVAL', PUSH_LUA, 2, k(room, key), k(room, 'd'), val, MSG_MAX, TTL]]);
    },
    async range(room, key) {
      const [r] = await pipe([['LRANGE', k(room, key), 0, -1]]);
      return r || [];
    },
    async lens(room, keys) {
      if (!keys.length) return [];
      return (await pipe(keys.map((key) => ['LLEN', k(room, key)]))).map(Number);
    },
    async take(room, key) {
      const [r] = await pipe([['EVAL', TAKE_LUA, 1, k(room, key)]]);
      return r || [];
    },
  };
}

// Память процесса: только для локальной разработки (на Vercel не переживает перезапуск).
function memoryStore() {
  const rooms = (globalThis.__ssRooms = globalThis.__ssRooms || new Map());
  const get = (room) => {
    if (!rooms.has(room)) rooms.set(room, { players: {}, draw: null, revealed: {}, kv: {}, lists: {} });
    return rooms.get(room);
  };
  return {
    kind: 'memory',
    async state(room) {
      const r = get(room);
      return { players: { ...r.players }, draw: r.draw ? JSON.parse(r.draw) : null, revealed: { ...r.revealed }, mode: r.mode || null };
    },
    async setRestore(room) {
      const r = get(room);
      if (r.mode === 'restore') return 'OK';
      if (Object.keys(r.players).length || r.draw) return 'NOT_RESTORE';
      r.mode = 'restore';
      return 'OK';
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
    async findRooms(id) {
      return [...rooms.entries()].filter(([, r]) => r.players[id]).map(([room, r]) => ({ room, t: Number(r.players[id].split('|')[0]) }));
    },
    async getMany(room, keys) {
      const r = get(room);
      return keys.map((key) => r.kv[key] ?? null);
    },
    async createThread(room, oKey, iKey, oVal, iVal) {
      const r = get(room);
      if (r.kv[oKey]) return r.kv[oKey];
      if (r.kv[iKey]) return 'DUP';
      r.kv[oKey] = oVal;
      r.kv[iKey] = iVal;
      return oVal;
    },
    async put(room, key, val) {
      get(room).kv[key] = val;
    },
    async incr(room, key) {
      const r = get(room);
      r.kv[key] = String(Number(r.kv[key] || 0) + 1);
      return Number(r.kv[key]);
    },
    async del(room, key) {
      delete get(room).kv[key];
    },
    async setNX(room, key, val) {
      const r = get(room);
      if (!r.kv[key]) r.kv[key] = val;
      return r.kv[key];
    },
    async push(room, key, val) {
      const l = (get(room).lists[key] = get(room).lists[key] || []);
      l.push(val);
      if (l.length > MSG_MAX) l.splice(0, l.length - MSG_MAX);
    },
    async range(room, key) {
      return [...(get(room).lists[key] || [])];
    },
    async lens(room, keys) {
      return keys.map((key) => (get(room).lists[key] || []).length);
    },
    async take(room, key) {
      const r = get(room), v = r.lists[key] || [];
      delete r.lists[key];
      return v;
    },
  };
}

function getStore() {
  const cfg = redisConfig();
  return cfg ? redisStore(cfg) : memoryStore();
}

module.exports = { getStore, MAX, envHint };
