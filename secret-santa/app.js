/* Тайный Санта: экраны, сеть, связка с мини-играми. */
(function () {
  'use strict';
  const { SlingGame, LetterScene, GiftScene } = window.SantaGame;
  const $ = (id) => document.getElementById(id);

  const RU = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ-'.split('');
  const EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ-'.split('');
  const MAX_NAME = 14;
  const EMOJI = ['🦌', '⛄', '🐧', '🧝'];

  // ---------- Идентификация без регистрации ----------
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }
  let myId = localStorage.getItem('ss_id');
  if (!myId) { myId = uuid(); localStorage.setItem('ss_id', myId); }

  function cleanRoom(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32); }
  let room = cleanRoom(new URLSearchParams(location.search).get('room')) || 'santa';
  const roomUrl = () => `${location.origin}${location.pathname}?room=${encodeURIComponent(room)}`;

  // ---------- API ----------
  async function api(method, body) {
    let r;
    try {
      r = method === 'GET'
        ? await fetch(`/api/room?room=${encodeURIComponent(room)}&id=${encodeURIComponent(myId)}`, { cache: 'no-store' })
        : await fetch('/api/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, id: myId, ...body }) });
    } catch (e) {
      throw new Error('NETWORK');
    }
    const data = await r.json().catch(() => ({ error: 'SERVER' }));
    if (!r.ok) throw new Error(data.error || 'SERVER');
    return data;
  }

  const ERR = {
    TAKEN: 'Такое имя уже занято — добавь букву 🙂',
    FULL: 'Уже набрались все 4 игрока',
    DRAWN: 'Жеребьёвка уже прошла',
    NAME: 'Имя: от 2 до 16 букв',
    NETWORK: 'Нет связи с сервером',
    SERVER: 'Ошибка сервера, попробуй ещё раз',
  };
  const errText = (e) => ERR[e.message] || ERR.SERVER;

  // ---------- UI helpers ----------
  let toastT;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }

  const pretty = (n) => n.charAt(0) + n.slice(1).toLowerCase();

  const game = new SlingGame($('game'));
  window.__santa = { game };
  let current = null;

  function show(name) {
    current = name;
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('on'));
    $('hudName').classList.remove('on');
    $('hudGift').classList.remove('on');
    stopPolling();
    if (name === 'name' || name === 'gift') {
      $(name === 'name' ? 'hudName' : 'hudGift').classList.add('on');
      game.start();
    } else {
      game.stop();
      $('scr' + name.charAt(0).toUpperCase() + name.slice(1)).classList.add('on');
    }
    if (name === 'lobby') startPolling();
  }

  async function share() {
    const url = roomUrl();
    const text = 'Залетай в Тайного Санту 🎅 Сбей своё имя рогаткой!';
    try {
      if (navigator.share) { await navigator.share({ title: 'Тайный Санта', text, url }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована 📋'); }
    catch (e) { window.prompt('Скопируй ссылку:', url); }
  }

  function setRoom(r) {
    room = r;
    history.replaceState(null, '', `?room=${encodeURIComponent(room)}`);
    $('roomName').textContent = room;
    $('roomName2').textContent = room;
  }

  function newRoom() {
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    const b = crypto.getRandomValues(new Uint8Array(5));
    setRoom('santa-' + Array.from(b, (x) => abc[x % abc.length]).join(''));
    toast('Новая комната создана — отправь ссылку друзьям');
    boot();
  }

  async function resetRoom() {
    if (!confirm('Сбросить игру для всех? Имена и жеребьёвка удалятся.')) return;
    try { await api('POST', { action: 'reset' }); toast('Игра сброшена'); boot(); }
    catch (e) { toast(errText(e)); }
  }

  // ---------- Мини-игра 1: имя ----------
  let alpha = 'RU';
  let name = '';
  const letterScene = new LetterScene(RU, (ch) => {
    if (name.length >= MAX_NAME) { toast('Слишком длинное имя'); return; }
    if (ch === '-' && (name.length === 0 || name.endsWith('-'))) return;
    name += ch;
    renderName(true);
  });
  Object.defineProperty(letterScene, 'top', { get: () => $('hudName').getBoundingClientRect().bottom });

  function renderName(bump) {
    const box = $('nameBox');
    box.textContent = name || 'твоё имя…';
    box.classList.toggle('empty', !name);
    if (bump) { box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); }
    $('btnReady').disabled = name.replace(/-/g, '').length < 2;
  }

  function startNameGame() {
    show('name');
    renderName(false);
    game.setScene(letterScene);
  }

  $('btnBack').onclick = () => { name = name.slice(0, -1); renderName(false); };
  $('btnAlpha').onclick = () => {
    alpha = alpha === 'RU' ? 'EN' : 'RU';
    $('btnAlpha').textContent = alpha;
    letterScene.setLetters(alpha === 'RU' ? RU : EN);
  };
  $('btnExit').onclick = () => boot();
  $('btnReady').onclick = async () => {
    const final = name.replace(/^-+|-+$/g, '');
    const btn = $('btnReady');
    btn.disabled = true;
    try {
      const s = await api('POST', { action: 'join', name: final });
      toast(`Принято! Ты — ${pretty(final)} 🎉`);
      renderLobby(s);
      show('lobby');
    } catch (e) {
      toast(errText(e));
      if (e.message === 'FULL' || e.message === 'DRAWN') boot();
    } finally {
      btn.disabled = false;
    }
  };

  // ---------- Лобби ----------
  let pollT = null;
  function startPolling() {
    stopPolling();
    pollT = setInterval(async () => {
      if (document.hidden) return;
      try {
        const s = await api('GET');
        if (!s.joined) { boot(); return; }
        renderLobby(s);
      } catch (e) { /* тихо повторим */ }
    }, 2500);
  }
  function stopPolling() { if (pollT) clearInterval(pollT); pollT = null; }

  function renderLobby(s) {
    const n = s.players.length;
    $('lobbyBar').style.width = (n / s.max) * 100 + '%';
    const slots = $('slots');
    slots.innerHTML = '';
    for (let i = 0; i < s.max; i++) {
      const p = s.players[i];
      const el = document.createElement('div');
      if (p) {
        el.className = 'slot' + (p.me ? ' me' : '');
        const st = s.drawn ? (p.revealed ? 'узнал(а) ✓' : 'ещё не открыл(а)') : 'готов ✓';
        el.innerHTML = `<div class="av">${EMOJI[i]}</div><div></div><div class="st ${s.drawn && !p.revealed ? 'wait' : ''}">${st}</div>`;
        el.children[1].textContent = pretty(p.name) + (p.me ? ' (ты)' : '');
      } else {
        el.className = 'slot empty';
        el.innerHTML = `<div class="av">❔</div><div class="dots">Ждём игрока</div>`;
      }
      slots.appendChild(el);
    }
    if (s.drawn) {
      $('lobbyEmoji').textContent = '🎄';
      $('lobbyTitle').textContent = 'Все в сборе — жеребьёвка готова!';
    } else {
      $('lobbyEmoji').textContent = '⏳';
      $('lobbyTitle').textContent = `Ждём игроков: ${n} из ${s.max}`;
    }
    $('btnDraw').style.display = s.drawn && !s.iRevealed ? '' : 'none';
    $('btnShowAgain').style.display = s.drawn && s.iRevealed ? '' : 'none';
    $('btnShare2').style.display = s.drawn ? 'none' : '';
    $('btnLeave').style.display = s.drawn ? 'none' : '';
  }

  $('btnLeave').onclick = async () => {
    if (!confirm('Выйти из комнаты и собрать имя заново?')) return;
    try { await api('POST', { action: 'leave' }); name = ''; startNameGame(); }
    catch (e) { toast(errText(e)); }
  };
  $('btnDraw').onclick = () => startGiftGame();
  $('btnShowAgain').onclick = () => revealResult();

  // ---------- Мини-игра 2: подарок ----------
  let giftScene = null;
  function startGiftGame() {
    show('gift');
    giftScene = new GiftScene(() => revealResult());
    Object.defineProperty(giftScene, 'top', { get: () => $('hudGift').getBoundingClientRect().bottom });
    game.setScene(giftScene);
  }
  $('btnGiftExit').onclick = () => boot();

  async function revealResult() {
    try {
      const s = await api('POST', { action: 'reveal' });
      $('resultName').textContent = pretty(s.target);
      $('resultName').classList.remove('hidden');
      show('result');
    } catch (e) {
      toast(errText(e));
      boot();
    }
  }
  $('resultName').onclick = () => $('resultName').classList.toggle('hidden');
  $('btnResultOk').onclick = () => { $('resultName').classList.add('hidden'); boot(); };

  // ---------- Кнопки старта ----------
  $('btnPlay').onclick = () => { name = ''; startNameGame(); };
  $('btnShare1').onclick = share;
  $('btnShare2').onclick = share;
  $('btnNewRoom').onclick = newRoom;
  $('btnFullNew').onclick = newRoom;
  $('btnFullReset').onclick = resetRoom;
  $('btnReset').onclick = resetRoom;

  // ---------- Старт ----------
  async function boot() {
    setRoom(room);
    let s;
    try { s = await api('GET'); }
    catch (e) {
      show('welcome');
      $('welcomeInfo').textContent = errText(e);
      return;
    }
    if (s.joined) { renderLobby(s); show('lobby'); return; }
    if (s.drawn || s.players.length >= s.max) {
      $('fullTitle').textContent = s.drawn ? 'Жеребьёвка уже прошла' : 'Комната заполнена';
      $('fullText').textContent = `Игроки: ${s.players.map((p) => pretty(p.name)).join(', ')}. Если это твоя игра, открой её с того же телефона и браузера.`;
      show('full');
      return;
    }
    $('welcomeInfo').textContent = s.players.length
      ? `Уже в игре: ${s.players.map((p) => pretty(p.name)).join(', ')} (${s.players.length}/${s.max})`
      : 'Пока никого нет — ты будешь первым!';
    if (s.storage === 'memory') $('welcomeInfo').textContent += ' · ⚠️ локальный режим (без Redis)';
    show('welcome');
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && current === 'lobby') api('GET').then(renderLobby).catch(() => {}); });
  boot();
})();
