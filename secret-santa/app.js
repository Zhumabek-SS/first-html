// Тайный Санта: микро-сайт (имя → счётчик → 3D-игра).
import { music } from './music.js';
const $ = (id) => document.getElementById(id);
const AVATARS = ['🦌', '⛄', '🐧', '🧝'];

// ---------- без регистрации: секретный ключ устройства ----------
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
}
// личная ссылка «открыть на другом устройстве»: ?me=<ключ> делает это устройство тобой
{
  const q = new URLSearchParams(location.search);
  const me = q.get('me');
  if (me && /^[A-Za-z0-9-]{16,64}$/.test(me)) {
    const old = localStorage.getItem('ss_id');
    if (old && old !== me) localStorage.setItem('ss_id_prev', old);
    localStorage.setItem('ss_id', me);
    q.delete('me');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    setTimeout(() => toast('Готово! Это устройство теперь ты 🎄'), 500);
  }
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
  PIN: 'PIN — от 4 до 8 цифр',
  BAD_PIN: 'Неверный PIN',
  LOCKED: 'Слишком много попыток. Подожди 15 минут',
  NO_PIN: 'Этот игрок ещё не задал PIN. Задай его там, где записывался (блок «Ты в игре как…»)',
  NO_NAME: 'Такого имени нет в этой комнате',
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
let pinChanging = false;
let knownPin;
let targetBad = false;

function render(s) {
  S = s;
  if (s.joined) localStorage.setItem('ss_room', room);
  // PIN и вход с другого устройства
  if (s.hasPin !== undefined) knownPin = s.hasPin; // в ответах на действия этого поля нет — помним последнее
  $('pinSet').hidden = !(s.joined && (knownPin === false || pinChanging));
  $('pinOk').hidden = !(s.joined && knownPin === true && !pinChanging);
  $('loginCard').hidden = s.joined || !s.players.length;
  if (!s.joined) {
    const sel = $('loginName');
    const want = s.players.map((p) => p.name).join('|');
    if (sel.dataset.names !== want) {
      sel.dataset.names = want;
      sel.innerHTML = '<option value="">Кто ты?</option>' + s.players.map(() => '<option></option>').join('');
      s.players.forEach((p, i) => { sel.options[i + 1].textContent = p.name; sel.options[i + 1].value = p.name; });
    }
  }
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
  if (s.waitOthers && s.joined) {
    const w = s.waitOthers, L = (a) => a.join(', ');
    const parts = [];
    if (w.unknown && w.unknown.length) parts.push(`${L(w.unknown)} тоже отметил(и) «Я не проходил игру». Так вычислить нельзя: игру не проходил только один. Пусть нажмёт «Изменить имя / кого жарю» и впишет, кого жарит.`);
    if (w.bad && w.bad.length) parts.push(`У ${L(w.bad)} проблема с именем того, кого он жарит (такого игрока нет или его уже вписал другой). Пусть откроет сайт, нажмёт «Изменить имя / кого жарю» и впишет имя точно как в списке.`);
    if (w.away && w.away.length) parts.push(`Ещё не открывал(и) сайт после записи: ${L(w.away)}. Пусть откроют ссылку.`);
    if (w.mismatch) parts.push('Кто-то из троих вписал не того человека. Пусть каждый проверит, кого он жарит, и при ошибке нажмёт «Изменить имя / кого жарю».');
    status = `⏳ Кнопка включится, когда сайт сможет вычислить, кого ты жаришь. Готово: ${w.ready} из ${w.total}. ` + parts.join(' ');
  }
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

// ---------- анонимные чаты: два отдельных ----------
// «kid» — чат с тем, кого ты жаришь (ты для него — 🎅 Тайный Санта, он не знает, что это ты);
// «santa» — чат с твоим Тайным Сантой (кто он — неизвестно).
let chatData = null;
let chatLoaded = -1;
let chatBusy = false;
const CH = {
  kid: { box: 'msgsKid', text: 'textKid', send: 'sendKid' },
  santa: { box: 'msgsSanta', text: 'textSanta', send: 'sendSanta' },
};
const chatTotal = (c) => c.kid + c.santa;

function renderChatMeta(s) {
  const on = !!(s.drawn && s.joined && s.chat);
  $('chatCard').hidden = !on;
  if (!on) return;
  if (chatTotal(s.chat) !== chatLoaded) loadChat();
  else if (chatData && s.chat.read && JSON.stringify(s.chat.read) !== JSON.stringify(chatData.read)) {
    chatData.read = s.chat.read; // собеседник открыл сайт — обновить галочки
    drawChat();
  }
}

function fmtTime(ts) {
  const d = new Date(ts), now = new Date();
  const hm = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString('ru', { day: 'numeric', month: 'short' }) + ', ' + hm;
}

function drawOne(t, force) {
  const kidName = chatData.kid.name;
  const list = chatData[t].msgs;
  const box = $(CH[t].box);
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = '';
  if (!list.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = t === 'kid' ? `Спроси, что подарить. ${kidName} увидит только «🎅 Тайный Санта» 🤫` : 'Санта пока молчит. Напиши ему, что хочешь в подарок 🎁';
    box.appendChild(e);
  }
  for (const m of list) {
    const el = document.createElement('div');
    el.className = 'msg' + (m.me ? ' me' : '') + (!m.me && t === 'santa' ? ' from-santa' : '');
    if (!m.me) {
      const w = document.createElement('b');
      w.className = 'who';
      w.textContent = t === 'kid' ? kidName : '🎅 Тайный Санта';
      el.appendChild(w);
    }
    el.appendChild(document.createTextNode(m.text));
    const tm = document.createElement('span');
    tm.className = 'tm';
    tm.textContent = fmtTime(m.ts);
    if (m.me) {
      const ok = ((chatData.read || {})[t] || 0) >= m.ts;
      const ck = document.createElement('span');
      ck.className = 'ck' + (ok ? ' read' : '');
      ck.textContent = ok ? ' ✓✓ прочитано' : ' ✓ отправлено';
      tm.appendChild(ck);
    }
    el.appendChild(tm);
    box.appendChild(el);
  }
  if (atBottom || force) box.scrollTop = box.scrollHeight;
}

function drawChat(force = {}) {
  if (!chatData) return;
  const kidName = chatData.kid.name;
  for (const el of document.querySelectorAll('.kidName')) el.textContent = kidName;
  $(CH.kid.text).placeholder = `Сообщение для: ${kidName}`;
  drawOne('kid', force.kid);
  drawOne('santa', force.santa);
}

function applyChat(d, sentTo) {
  const inc = (t) => d[t].msgs.filter((m) => !m.me).length;
  const force = { [sentTo]: true };
  if (chatData) {
    if (inc('santa') > chatData.santa.msgs.filter((m) => !m.me).length) { toast('🎅 Твой Тайный Санта написал тебе!'); force.santa = true; }
    if (inc('kid') > chatData.kid.msgs.filter((m) => !m.me).length) { toast(`🎁 ${d.kid.name} ответил(а) тебе!`); force.kid = true; }
  } else force.kid = force.santa = true;
  chatData = d;
  chatLoaded = d.kid.msgs.length + d.santa.msgs.length;
  if (S && S.chat) { S.chat.kid = d.kid.msgs.length; S.chat.santa = d.santa.msgs.length; S.chat.read = d.read; }
  drawChat(force);
}

async function loadChat() {
  if (chatBusy) return;
  chatBusy = true;
  try { applyChat(await api('POST', { action: 'chat' })); }
  catch (e) {}
  finally { chatBusy = false; }
}

async function sendChat(t) {
  const ta = $(CH[t].text);
  const text = ta.value.trim();
  if (!text) return;
  $(CH[t].send).disabled = true;
  try {
    const d = await api('POST', { action: 'send', to: t, text });
    ta.value = '';
    autoGrow(ta);
    applyChat(d, t);
  } catch (e) { toast(errText(e)); }
  finally { $(CH[t].send).disabled = false; }
}
const autoGrow = (ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
for (const t of ['kid', 'santa']) {
  const ta = $(CH[t].text);
  $(CH[t].send).onclick = () => sendChat(t);
  ta.addEventListener('input', () => autoGrow(ta));
  ta.addEventListener('keydown', (e) => {
    // на компьютере Enter отправляет, Shift+Enter — новая строка
    if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); sendChat(t); }
  });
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
    myTarget = null; lastCount = -1; chatData = null; chatLoaded = -1;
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

// перенос на другое устройство: личная ссылка с ключом (никому, кроме себя, не отправлять!)
$('btnDevice').onclick = async () => {
  const url = `${roomUrl()}&me=${encodeURIComponent(myId)}`;
  if (!confirm('Это ТВОЯ личная ссылка: кто её откроет, станет тобой и увидит, кого ты жаришь, и твои чаты.\nОтправь её только себе (например, в «Избранное» Telegram) и открой на телефоне.')) return;
  try { if (navigator.share && 'ontouchstart' in window) { await navigator.share({ title: 'Мой вход в Тайного Санту', url }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Личная ссылка скопирована 📋 Отправь её себе и открой на телефоне'); }
  catch (e) { prompt('Скопируй и отправь себе:', url); }
};

$('btnPin').onclick = async () => {
  const pin = $('pinNew').value.trim();
  if (!/^\d{4,8}$/.test(pin)) { toast('PIN — от 4 до 8 цифр'); return; }
  $('btnPin').disabled = true;
  try {
    const r = await api('POST', { action: 'setpin', pin });
    $('pinNew').value = '';
    pinChanging = false;
    knownPin = true; if (S) render(S);
    toast('PIN сохранён 🔐 Запомни его!');
  } catch (e) { toast(errText(e)); }
  finally { $('btnPin').disabled = false; }
};
$('btnPinChange').onclick = () => { pinChanging = true; if (S) render(S); $('pinNew').focus(); };

$('btnLogin').onclick = async () => {
  const name = $('loginName').value, pin = $('loginPin').value.trim();
  if (!name) { toast('Выбери своё имя'); return; }
  if (!/^\d{4,8}$/.test(pin)) { toast('PIN — от 4 до 8 цифр'); return; }
  $('btnLogin').disabled = true;
  try {
    const r = await api('POST', { action: 'login', name, pin });
    const old = localStorage.getItem('ss_id');
    if (old && old !== r.id) localStorage.setItem('ss_id_prev', old);
    localStorage.setItem('ss_id', r.id);
    localStorage.setItem('ss_room', room);
    location.replace(`${location.pathname}?room=${encodeURIComponent(room)}`);
  } catch (e) { toast(errText(e)); $('btnLogin').disabled = false; }
};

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
  myTarget = null; lastCount = -1; chatData = null; chatLoaded = -1;
  refresh();
  share();
};

$('btnReset').onclick = async () => {
  if (S && S.drawn) {
    const w = prompt('Жеребьёвка уже прошла. Сброс удалит её у ВСЕХ, и придётся записываться заново.\nЧтобы подтвердить, напиши: СБРОС');
    if ((w || '').trim().toUpperCase() !== 'СБРОС') return;
  } else if (!confirm('Сбросить игру для ВСЕХ? Имена удалятся.')) return;
  try { myTarget = null; chatData = null; chatLoaded = -1; render(await api('POST', { action: 'reset' })); toast('Игра сброшена'); }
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
// пока ждём участников — опрос раз в 3 с, после жеребьёвки реже (бережём лимит запросов базы)
let lastPoll = 0;
setInterval(() => {
  const every = S && S.drawn && !S.waitOthers ? 7000 : 3000;
  if (!document.hidden && $('game').hidden && Date.now() - lastPoll >= every - 100) { lastPoll = Date.now(); refresh(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
$('unknownBox').onchange = () => { if (S) render(S); };
