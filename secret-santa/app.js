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
// комната из ссылки; если ссылки нет — та, где ты записан на этом телефоне
const urlRoom = cleanRoom(new URLSearchParams(location.search).get('room'));
const urlRestore = new URLSearchParams(location.search).get('restore') === '1';
let room = urlRoom || cleanRoom(localStorage.getItem('ss_room')) || 'santa';
if (!urlRoom && room !== 'santa') history.replaceState(null, '', `?room=${room}`);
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
  TARGET: 'Впиши, кого ты жаришь (имя из прошлой игры)',
  SELF: 'Себя жарить нельзя 🙂 Впиши того, кто выпал тебе',
  NOT_RESTORE: 'В этой комнате уже идёт обычная игра',
  NOT_PLAYER: 'Сбросить может только участник этой комнаты',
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
let targetBad = false;

function render(s) {
  S = s;
  if (s.joined) localStorage.setItem('ss_room', room);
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
  const restore = urlRestore || !!s.restore;
  $('restoreNote').hidden = !restore;
  $('unknownWrap').hidden = !restore;
  $('targetInput').hidden = !restore || $('unknownBox').checked;
  $('btnLeave').hidden = s.drawn && !s.restore;
  $('btnLeave').textContent = s.restore ? 'Изменить имя / кого жарю' : 'Изменить имя';
  $('btnReset').hidden = n > 0 && !s.joined;
  if (s.joined) $('myName').textContent = s.myName;

  let status;
  if (s.restore && s.drawn) status = s.joined ? 'Прошлая игра восстановлена 🎉' : 'Все 4 места заняты, игра уже идёт.';
  else if (s.restore) status = `♻️ Восстанавливаем прошлую игру: ждём ещё ${s.max - n}…`;
  else if (s.drawn) status = s.joined ? 'Все в сборе! Жеребьёвка готова 🎉' : 'Все 4 места заняты, игра уже идёт.';
  else if (n === 0) status = 'Пока никого. Будь первым!';
  else status = `Ждём ещё ${s.max - n} ${s.max - n === 1 ? 'человека' : 'человек'}…`;
  $('status').textContent = status;

  $('btnPlay').hidden = !(s.drawn && s.joined && !s.iRevealed);
  $('btnPlay').disabled = !!s.waitOthers;
  if (s.waitOthers && s.joined) status = `⏳ Чтобы сайт вычислил, кого ты жаришь, остальные должны открыть эту ссылку. Уже зашли: ${s.waitOthers.ready} из ${s.waitOthers.total}`;
  $('status').textContent = status;
  $('btnReplay').hidden = !(s.drawn && s.joined && s.iRevealed);
  $('resultBox').hidden = !(s.drawn && s.joined && s.iRevealed && myTarget);
  if (myTarget) $('resultName').textContent = accusative(myTarget);
  const warn = targetBad ? `Имени «${myTarget}» нет среди игроков. Проверь, как оно написано, и нажми «Изменить имя», чтобы вписать заново.`
    : s.chatErr === 'DUP' ? 'Похоже, кто-то ещё вписал этого же человека. Проверь, точно ли ты жаришь именно его, и при ошибке нажми «Изменить имя».'
    : s.chatErr === 'NOKID' ? 'Такого имени нет среди игроков: нажми «Изменить имя» и впиши заново.' : '';
  $('targetWarn').hidden = !warn;
  $('targetWarn').textContent = warn;
  $('btnShare').textContent = s.drawn ? '🔗 Скопировать ссылку на эту комнату' : '📨 Отправить ссылку друзьям';
  $('btnDemo').hidden = s.drawn;
  $('storageWarn').hidden = !(s.storage === 'memory' && !/^(localhost|127\.)/.test(location.hostname));
  if (s.storage === 'memory') $('storageHint').textContent = s.envHint && s.envHint.length ? 'Сервер видит: ' + s.envHint.join(', ') : 'Сервер не видит ни одной переменной базы.';
  $('secretNote').hidden = !(s.drawn && s.joined);
  if (s.drawn && s.joined && s.iRevealed && !myTarget) loadTarget();
  renderChatMeta(s);
}

// ---------- анонимный чат ----------
// «kid» — тот, кого ты жаришь (ты его тайный Санта), «santa» — твой тайный Санта (кто он — неизвестно).
let chatTab = 'kid';
let chatData = null;
const chatLoaded = { kid: -1, santa: -1 };
let chatBusy = false;
const seenKey = (t) => `ss_seen_${room}_${(S && S.chat && S.chat.id) || ''}_${t}`;
const seen = (t) => Number(localStorage.getItem(seenKey(t)) || 0);
const markSeen = (t, n) => localStorage.setItem(seenKey(t), String(n));

function renderChatMeta(s) {
  const on = !!(s.drawn && s.joined && s.chat);
  $('chatCard').hidden = !on;
  if (!on) return;
  for (const t of ['kid', 'santa']) {
    const unread = t === chatTab ? 0 : Math.max(0, s.chat[t] - seen(t));
    const b = $(t === 'kid' ? 'bdKid' : 'bdSanta');
    b.hidden = !unread;
    b.textContent = unread > 9 ? '9+' : unread;
  }
  // новое письмо от Санты — заметное уведомление
  if (chatTab !== 'santa' && s.chat.santa > seen('santa') && s.chat.santa !== renderChatMeta.lastSanta && renderChatMeta.lastSanta !== undefined) {
    toast('🎅 Тайный Санта написал тебе! Открой вкладку «Мой Санта»');
  }
  renderChatMeta.lastSanta = s.chat.santa;
  if (s.chat[chatTab] !== chatLoaded[chatTab]) loadChat();
}

function fmtTime(ts) {
  const d = new Date(ts), now = new Date();
  const hm = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString('ru', { day: 'numeric', month: 'short' }) + ', ' + hm;
}

function drawChat() {
  if (!chatData) return;
  const kidName = chatData.kid.name;
  $('tabKidName').textContent = kidName;
  $('tabKid').classList.toggle('on', chatTab === 'kid');
  $('tabSanta').classList.toggle('on', chatTab === 'santa');
  $('chatHint').textContent = chatTab === 'kid'
    ? `Ты Тайный Санта для: ${kidName}. Пиши смело — вместо твоего имени будет «🎅 Тайный Санта». Спроси, что подарить!`
    : 'Здесь пишет твой Тайный Санта. Кто это — секрет 🤫 Расскажи ему, что хочешь получить!';
  $('chatText').placeholder = chatTab === 'kid' ? `Сообщение для: ${kidName}` : 'Мои пожелания…';
  const list = chatData[chatTab].msgs;
  const box = $('msgs');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = '';
  if (!list.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = chatTab === 'kid' ? `Напиши первым — ${kidName} не узнает, что это ты 🤫` : 'Санта пока молчит. Напиши свои пожелания первым! 🎁';
    box.appendChild(e);
  }
  for (const m of list) {
    const el = document.createElement('div');
    el.className = 'msg' + (m.me ? ' me' : '');
    if (!m.me) {
      const w = document.createElement('b');
      w.className = 'who';
      w.textContent = chatTab === 'kid' ? kidName : '🎅 Тайный Санта';
      el.appendChild(w);
    }
    el.appendChild(document.createTextNode(m.text));
    const tm = document.createElement('span');
    tm.className = 'tm';
    tm.textContent = fmtTime(m.ts);
    el.appendChild(tm);
    box.appendChild(el);
  }
  if (atBottom || drawChat.force) box.scrollTop = box.scrollHeight;
  drawChat.force = false;
}

function applyChat(d) {
  chatData = d;
  for (const t of ['kid', 'santa']) chatLoaded[t] = d[t].msgs.length;
  markSeen(chatTab, chatLoaded[chatTab]);
  if (S && S.chat) { S.chat.kid = chatLoaded.kid; S.chat.santa = chatLoaded.santa; }
  drawChat();
  if (S) renderChatMeta(S);
}

async function loadChat() {
  if (chatBusy) return;
  chatBusy = true;
  try { applyChat(await api('POST', { action: 'chat' })); }
  catch (e) {}
  finally { chatBusy = false; }
}

function switchTab(t) {
  chatTab = t;
  drawChat.force = true;
  if (chatData) { markSeen(t, chatData[t].msgs.length); drawChat(); }
  if (S) renderChatMeta(S);
}
$('tabKid').onclick = () => switchTab('kid');
$('tabSanta').onclick = () => switchTab('santa');

async function sendChat() {
  const ta = $('chatText');
  const text = ta.value.trim();
  if (!text) return;
  $('chatSend').disabled = true;
  try {
    const d = await api('POST', { action: 'send', to: chatTab, text });
    ta.value = '';
    autoGrow();
    drawChat.force = true;
    applyChat(d);
  } catch (e) { toast(errText(e)); }
  finally { $('chatSend').disabled = false; }
}
$('chatSend').onclick = sendChat;
const autoGrow = () => { const ta = $('chatText'); ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
$('chatText').addEventListener('input', autoGrow);
$('chatText').addEventListener('keydown', (e) => {
  // на компьютере Enter отправляет, Shift+Enter — новая строка
  if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); sendChat(); }
});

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
  try {
    const r = await api('POST', { action: 'reveal' });
    myTarget = r.target; targetBad = !!r.targetBad;
    // в ответе нет счётчиков чата — берём их из последнего опроса, иначе чат мигнёт и спрячется
    if (S && !r.chat && S.chat) { r.chat = S.chat; r.chatErr = S.chatErr; }
    render(r);
    if (!r.chat) refresh();
  } catch (e) {}
}

async function refresh() {
  try {
    const s = await api('GET');
    render(s);
    // открыли без ссылки или чужую заполненную комнату — ищем комнату, где записан этот телефон
    if (!s.joined && !refresh.searched && (!urlRoom || s.players.length >= s.max)) findMyRoom();
  }
  catch (e) { console.error('refresh', e); $('status').textContent = errText(e); }
}

// Открыли сайт без ссылки и тут не записаны — ищем комнату, где записан этот телефон.
async function findMyRoom() {
  refresh.searched = true;
  try {
    const { rooms } = await api('POST', { action: 'find' });
    const r = rooms && rooms.find((x) => x !== room);
    if (!r) return;
    room = r;
    history.replaceState(null, '', `?room=${room}`);
    myTarget = null; lastCount = -1; chatData = null; chatLoaded.kid = chatLoaded.santa = -1;
    toast('Нашли твою комнату 🎄');
    refresh();
  } catch (e) {}
}

// ---------- кнопки ----------
$('btnJoin').onclick = async () => {
  const name = $('nameInput').value.replace(/\s+/g, ' ').trim();
  if (name.length < 2) { toast('Напиши имя хотя бы из 2 букв'); return; }
  $('btnJoin').disabled = true;
  try {
    const body = { action: 'join', name };
    if (!$('unknownWrap').hidden && $('unknownBox').checked) body.unknown = true;
    else if (!$('targetInput').hidden) body.target = $('targetInput').value.replace(/\s+/g, ' ').trim();
    if (body.target !== undefined && body.target.length < 2) { toast('Впиши, кого ты жаришь'); return; }
    const s = await api('POST', body);
    myTarget = null; targetBad = false;
    toast(`Ура, ${s.myName}, ты в игре! 🎄`);
    $('nameInput').blur();
    render(s);
  } catch (e) { toast(errText(e)); refresh(); }
  finally { $('btnJoin').disabled = false; }
};
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

$('btnLeave').onclick = async () => {
  if (!confirm('Убрать твоё имя из списка, чтобы ввести заново?')) return;
  try { const s = await api('POST', { action: 'leave' }); $('nameInput').value = S && S.myName || ''; myTarget = null; targetBad = false; render(s); }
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
  myTarget = null; lastCount = -1; chatData = null; chatLoaded.kid = chatLoaded.santa = -1;
  refresh();
  share();
};

$('btnReset').onclick = async () => {
  if (S && S.drawn) {
    const w = prompt('Жеребьёвка уже прошла. Сброс удалит её у ВСЕХ, и придётся записываться заново.\nЧтобы подтвердить, напиши: СБРОС');
    if ((w || '').trim().toUpperCase() !== 'СБРОС') return;
  } else if (!confirm('Сбросить игру для ВСЕХ? Имена удалятся.')) return;
  try { myTarget = null; chatData = null; chatLoaded.kid = chatLoaded.santa = -1; render(await api('POST', { action: 'reset' })); toast('Игра сброшена'); }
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
      // после игры показываем анонимный чат
      setTimeout(() => { if (!$('chatCard').hidden) $('chatCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 1500);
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
// (на iPhone — только по touchend/click; разблокировку звука делает music.js)
const kick = () => {
  music.unlock();
  if ($('game').hidden) music.play('jingle');
  for (const ev of ['touchend', 'click', 'keydown']) window.removeEventListener(ev, kick);
};
for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, kick);

// ---------- старт и опрос ----------
refresh();
setInterval(() => { if (!document.hidden && $('game').hidden) refresh(); }, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
$('unknownBox').onchange = () => { if (S) render(S); };
