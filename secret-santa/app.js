// Тайный Санта: микро-сайт (имя → счётчик → 3D-игра).
import { music } from './music.js';
const $ = (id) => document.getElementById(id);
const AVATARS = ['🦌', '⛄', '🐧', '🧝'];

// ---------- без регистрации: секретный ключ устройства ----------
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
}
let myId = localStorage.getItem('ss_id');
if (!myId) { myId = uuid(); localStorage.setItem('ss_id', myId); }

const cleanRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
let room = cleanRoom(new URLSearchParams(location.search).get('room')) || 'santa';
const roomUrl = () => `${location.origin}${location.pathname}?room=${encodeURIComponent(room)}`;

async function api(method, body) {
  let r;
  try {
    r = method === 'GET'
      ? await fetch(`/api/room?room=${encodeURIComponent(room)}&id=${encodeURIComponent(myId)}`, { cache: 'no-store' })
      : await fetch('/api/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, id: myId, ...body }) });
  } catch (e) { throw new Error('NETWORK'); }
  const data = await r.json().catch(() => ({ error: 'SERVER' }));
  if (!r.ok) throw new Error(data.error || 'SERVER');
  return data;
}

const ERR = {
  TAKEN: 'Это имя уже занято, добавь фамилию или эмодзи-букву 🙂',
  FULL: 'Уже записались все 4 участника',
  DRAWN: 'Жеребьёвка уже прошла',
  NAME: 'Имя: от 2 до 20 букв',
  NETWORK: 'Нет связи с сервером',
  SERVER: 'Ошибка сервера, попробуй ещё раз',
};
const errText = (e) => ERR[e.message] || ERR.SERVER;

let toastT;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2800);
}

// ---------- снег на фоне ----------
(function snowfall() {
  const c = $('snow'), ctx = c.getContext('2d');
  let w, h, flakes = [];
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    c.width = w * d; c.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    flakes = Array.from({ length: Math.round((w * h) / 9000) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4, v: 20 + Math.random() * 40, p: Math.random() * 6 }));
  }
  size();
  addEventListener('resize', size);
  let last = performance.now();
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!$('game').hidden) return requestAnimationFrame(loop);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const f of flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(now / 1000 + f.p) * 12 * dt;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    requestAnimationFrame(loop);
  })(last);
})();

// ---------- состояние ----------
let S = null;
let lastCount = -1;
let myTarget = null;

function render(s) {
  S = s;
  $('roomName').textContent = room;
  const n = s.players.length;
  if (n !== lastCount) {
    $('cnt').textContent = n;
    if (lastCount !== -1) { $('cnt').classList.remove('bump'); void $('cnt').offsetWidth; $('cnt').classList.add('bump'); }
    lastCount = n;
  }
  const slots = $('slots');
  slots.innerHTML = '';
  for (let i = 0; i < s.max; i++) {
    const p = s.players[i];
    const el = document.createElement('div');
    el.className = 'slot' + (p ? ' on' : '') + (p && p.me ? ' mine' : '');
    el.innerHTML = `<div class="av">${AVATARS[i]}</div><div class="nm"></div>`;
    el.querySelector('.nm').textContent = p ? p.name : '…';
    slots.appendChild(el);
  }
  $('joinCard').hidden = s.joined || s.drawn || n >= s.max;
  $('meCard').hidden = !s.joined;
  $('btnLeave').hidden = s.drawn;
  if (s.joined) $('myName').textContent = s.myName;

  let status;
  if (s.drawn) status = s.joined ? 'Все в сборе! Жеребьёвка готова 🎉' : 'Все 4 места заняты, игра уже идёт.';
  else if (n === 0) status = 'Пока никого. Будь первым!';
  else status = `Ждём ещё ${s.max - n} ${s.max - n === 1 ? 'человека' : 'человек'}…`;
  $('status').textContent = status;

  $('btnPlay').hidden = !(s.drawn && s.joined && !s.iRevealed);
  $('btnReplay').hidden = !(s.drawn && s.joined && s.iRevealed);
  $('resultBox').hidden = !(s.drawn && s.joined && s.iRevealed && myTarget);
  if (myTarget) $('resultName').textContent = accusative(myTarget);
  $('btnShare').hidden = s.drawn;
  $('btnDemo').hidden = s.drawn;
  $('storageWarn').hidden = !(s.storage === 'memory' && !/^(localhost|127\.)/.test(location.hostname));
  if (s.storage === 'memory') $('storageHint').textContent = s.envHint && s.envHint.length ? 'Сервер видит: ' + s.envHint.join(', ') : 'Сервер не видит ни одной переменной базы.';
  $('secretNote').hidden = !(s.drawn && s.joined);
  if (s.drawn && s.joined && s.iRevealed && !myTarget) loadTarget();
}

// «жарить» кого? — винительный падеж имени: Арс → Арса, Нарим → Нарима, Аня → Аню, Маша → Машу
export function accusative(full) {
  const [w, ...rest] = String(full).split(' ');
  const low = w.toLowerCase();
  const keepCase = (base, end) => base + (w === w.toUpperCase() && w.length > 1 ? end.toUpperCase() : end);
  let out = w;
  if (/[а-яё]/i.test(w) && w.length > 1) {
    if (low.endsWith('ия')) out = keepCase(w.slice(0, -1), 'ю');
    else if (low.endsWith('а')) out = keepCase(w.slice(0, -1), 'у');
    else if (low.endsWith('я')) out = keepCase(w.slice(0, -1), 'ю');
    else if (low.endsWith('й') || low.endsWith('ь')) out = keepCase(w.slice(0, -1), 'я');
    else if (/[бвгджзклмнпрстфхцчшщ]$/.test(low)) out = keepCase(w, 'а');
  }
  return [out, ...rest].join(' ');
}

async function loadTarget() {
  try { const r = await api('POST', { action: 'reveal' }); myTarget = r.target; render(r); } catch (e) {}
}

async function refresh() {
  try { render(await api('GET')); }
  catch (e) { $('status').textContent = errText(e); }
}

// ---------- кнопки ----------
$('btnJoin').onclick = async () => {
  const name = $('nameInput').value.replace(/\s+/g, ' ').trim();
  if (name.length < 2) { toast('Напиши имя хотя бы из 2 букв'); return; }
  $('btnJoin').disabled = true;
  try {
    const s = await api('POST', { action: 'join', name });
    toast(`Ура, ${s.myName}, ты в игре! 🎄`);
    $('nameInput').blur();
    render(s);
  } catch (e) { toast(errText(e)); refresh(); }
  finally { $('btnJoin').disabled = false; }
};
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

$('btnLeave').onclick = async () => {
  if (!confirm('Убрать твоё имя из списка, чтобы ввести заново?')) return;
  try { const s = await api('POST', { action: 'leave' }); $('nameInput').value = S && S.myName || ''; render(s); }
  catch (e) { toast(errText(e)); }
};

async function share() {
  const url = roomUrl();
  try { if (navigator.share) { await navigator.share({ title: 'Тайный Санта 🎅', text: 'Записывайся в Тайного Санту!', url }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована 📋'); }
  catch (e) { prompt('Скопируй ссылку:', url); }
}
$('btnShare').onclick = share;

$('btnNewRoom').onclick = () => {
  if (!confirm('Создать новую пустую комнату? Друзьям нужно будет отправить новую ссылку.')) return;
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  room = 'santa-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => abc[x % abc.length]).join('');
  history.replaceState(null, '', `?room=${room}`);
  myTarget = null; lastCount = -1;
  refresh();
  share();
};

$('btnReset').onclick = async () => {
  if (S && S.drawn) {
    const w = prompt('Жеребьёвка уже прошла. Сброс удалит её у ВСЕХ, и придётся записываться заново.\nЧтобы подтвердить, напиши: СБРОС');
    if ((w || '').trim().toUpperCase() !== 'СБРОС') return;
  } else if (!confirm('Сбросить игру для ВСЕХ? Имена удалятся.')) return;
  try { myTarget = null; render(await api('POST', { action: 'reset' })); toast('Игра сброшена'); }
  catch (e) { toast(errText(e)); }
};

$('resultName').onclick = () => $('resultName').classList.toggle('blur');

// ---------- 3D-игра ----------
let gameMod = null;
async function openGame(demo = false) {
  const root = $('game');
  const loading = document.createElement('div');
  loading.className = 'loading-game';
  loading.textContent = 'Загружаем арену… 🐧';
  document.body.appendChild(loading);
  try {
    gameMod = gameMod || (await import('./game3d.bundle.js'));
  } catch (e) {
    loading.remove();
    toast('Не удалось загрузить игру');
    return;
  }
  loading.remove();
  root.hidden = false;
  document.body.style.overflow = 'hidden';
  gameMod.startGame(root, {
    music,
    acc: accusative,
    onKill: async () => {
      if (demo === true) return 'Тестовый Санта 🎅';
      const r = await api('POST', { action: 'reveal' });
      myTarget = r.target;
      S = r;
      return r.target;
    },
    onExit: () => {
      root.hidden = true;
      music.play('jingle');
      document.body.style.overflow = '';
      refresh();
    },
  });
}
$('btnPlay').onclick = () => openGame();
$('btnReplay').onclick = () => openGame();
// тестовый режим: поиграть одному, без записи и без настоящей жеребьёвки
$('btnDemo').onclick = () => openGame(true);

// ---------- музыка ----------
const musicBtn = $('btnMusic');
const syncMusic = () => (musicBtn.textContent = music.enabled ? '🔊' : '🔇');
syncMusic();
musicBtn.onclick = (e) => {
  e.stopPropagation();
  music.setEnabled(!music.enabled);
  if (music.enabled && $('game').hidden) music.play('jingle');
  syncMusic();
};
// браузеры дают включить звук только после первого касания
const kick = () => {
  if ($('game').hidden) music.play('jingle');
  window.removeEventListener('pointerdown', kick);
  window.removeEventListener('keydown', kick);
};
window.addEventListener('pointerdown', kick);
window.addEventListener('keydown', kick);
document.addEventListener('visibilitychange', () => {
  if (!music.ctx) return;
  if (document.hidden) music.ctx.suspend();
  else music.ctx.resume();
});

// ---------- старт и опрос ----------
refresh();
setInterval(() => { if (!document.hidden && $('game').hidden) refresh(); }, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
