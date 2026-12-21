// 3D-игра «Олень против пингвинов». Собирается в game3d.bundle.js (npm run bundle).
import * as THREE from 'three';
import { M, mesh, makeReindeer, makePenguin, makeFish, makeTree, makeGift, makeAK, makeSanta, rand } from './models.js';
import { runDance } from './dance.js';

const R = 14; // радиус арены
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAngle = (a, b, t) => {
  const d = (((b - a + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  return a + d * t;
};

// ---------- баланс ----------
const DEER_HP = 100;
const FISH_DMG = 14;
const BIG_FISH_DMG = 22;
const PENG_HP = 8;

const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

export function startGame(root, opts) {
  const music = opts.music;
  const sfx = {
    swing: () => music.fx(300, 120, 0.18, 'triangle', 0.08),
    bonk: () => { music.fx(220, 90, 0.15, 'square', 0.1); music.fx(1400, 1800, 0.08, 'sine', 0.06, 0.02); },
    squeak: () => music.fx(1200, 1900, 0.12, 'sine', 0.07, 0.05),
    dodge: () => music.fx(500, 900, 0.12, 'sine', 0.05),
    slap: () => music.fx(500, 80, 0.2, 'sawtooth', 0.1),
    throw: () => music.fx(700, 400, 0.12, 'sine', 0.04),
    rage: () => { music.fx(160, 90, 0.5, 'sawtooth', 0.08); music.fx(1800, 2400, 0.3, 'square', 0.03, 0.1); },
    heart: () => { music.fx(70, 50, 0.12, 'sine', 0.25); music.fx(70, 50, 0.1, 'sine', 0.2, 0.18); },
    die: () => { [392, 330, 262, 196].forEach((f, i) => music.fx(f, f * 0.97, 0.35, 'triangle', 0.1, i * 0.25)); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => music.fx(f, f, 0.35, 'triangle', 0.1, i * 0.12)),
  };

  root.innerHTML = `
    <canvas class="g-canvas"></canvas>
    <div class="g-labels"></div>
    <div class="g-vignette"></div>
    <div class="g-hud">
      <button class="g-pill g-exit" aria-label="Выйти">✕</button>
      <div class="g-deerhp"><span>🦌</span><div class="g-bar"><i></i></div></div>
      <button class="g-pill g-mute" aria-label="Звук">🔊</button>
    </div>
    <div class="g-hint">Подбеги к любому пингвину и бей битой!</div>
    <div class="g-joy"><div class="g-joy-base"><div class="g-joy-knob"></div></div></div>
    <button class="g-attack" aria-label="Удар битой"><svg class="g-bat" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(40 32 32)"><path d="M26 9 Q26 2 32 2 Q38 2 38 9 L34.6 43 L34.6 55 L29.4 55 L29.4 43 Z" fill="#e3a868" stroke="#5a3214" stroke-width="2.2" stroke-linejoin="round"/><path d="M29 8 Q29.5 5 32 4.5" stroke="#fff6e0" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/><rect x="29.4" y="45" width="5.2" height="10" fill="#222"/><ellipse cx="32" cy="57.5" rx="5.6" ry="2.6" fill="#e3a868" stroke="#5a3214" stroke-width="2"/></g></svg></button>
    <button class="g-dash" aria-label="Рывок">💨</button>
    <div class="g-cine"><i></i><i></i><div class="g-cine-cap"></div></div>
    <div class="g-flash"></div>
    <div class="g-slap">🐟 Шлёп!</div>
    <div class="g-modal g-intro">
      <div class="g-card">
        <div class="g-emoji">🦌⚾🐧</div>
        <h2>Ты — олень Рудольф</h2>
        <p>На арене 3 пингвина, под каждым спрятано имя. Выбери любого и завали его битой. Под поверженным окажется тот, кому ты даришь подарок.</p>
        <p class="g-small">⚠️ Пингвины кидаются рыбой, и теперь <b>это больно</b>. Раненые звереют: бегают быстрее и кидают по три рыбы сразу. Иногда уворачиваются.</p>
        <p class="g-small">Если Рудольф падёт, придётся станцевать на шесте перед голодной публикой 💃</p>
        <p class="g-small">Джойстик под левым пальцем, справа удар битой и 💨 рывок: во время рывка рыба не попадает. На компьютере: WASD, пробел и Shift.</p>
        <button class="g-btn g-go">Погнали! 🎄</button>
      </div>
    </div>
    <div class="g-modal g-sound" hidden>
      <div class="g-card">
        <div class="g-emoji g-sound-ico">🔊</div>
        <h2>Включи звук!</h2>
        <p><b>Весь прикол — в звуке:</b> музыка, автоматы, драма и песня для танца на шесте.</p>
        <p class="g-small">Сделай громкость погромче. Кнопка 🔊 сверху справа должна быть включена. На iPhone, если всё равно тихо, — сними беззвучный режим (переключатель сбоку) и нажми кнопку ниже ещё раз.</p>
        <button class="g-btn g-sound-on">🔊 Звук включён, погнали!</button>
        <button class="g-btn ghost g-sound-off">Играть без звука (скучно)</button>
      </div>
    </div>
    <div class="g-drama"></div>
    <div class="g-dead" hidden>
      <div class="g-santa-say">🎅 «Станцуй, детка, и сияй!» ✨</div>
      <div class="g-dead-bottom">
        <div class="g-dead-q">Станцуешь на шесте перед пингвинами? Набери очки — и Рудольф вернётся с 50% здоровья.</div>
        <div class="g-dead-btns"><button class="g-btn g-dance">💃 Станцевать</button><button class="g-btn ghost g-giveup">Сдаться</button></div>
      </div>
    </div>
    <div class="g-modal g-result" hidden>
      <div class="g-card">
        <div class="g-emoji">🎁</div>
        <h2>🔥 Ты жаришь…</h2>
        <div class="g-name"></div>
        <p class="g-small">Это знаешь только ты. Никому не говори 🤫</p>
        <button class="g-btn g-done">Готово</button>
      </div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('.g-canvas');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // на телефонах ограничиваем чёткость: иначе iPhone (особенно во встроенном браузере Telegram) лагает
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x24366e);
  scene.fog = new THREE.Fog(0x24366e, 22, 48);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);

  scene.add(new THREE.HemisphereLight(0xe6eeff, 0x6a7bb0, 1.6));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.6);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
  scene.add(sun);

  // ---------- арена ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), M(0xeef4ff));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.15, R + 0.15, 64), M(0xb9d3ff));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);
  const snowMat = M(0xffffff);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU;
    const b = mesh(new THREE.SphereGeometry(1, 10, 8), snowMat, Math.cos(a) * (R + 1.4), 0, Math.sin(a) * (R + 1.4), scene);
    b.scale.set(rand(1.1, 1.6), rand(0.3, 0.5), rand(1.1, 1.6));
    b.receiveShadow = true;
  }
  const treeLights = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.2;
    const t = makeTree(rand(0.9, 1.5), i % 2 === 0);
    t.position.set(Math.cos(a) * (R + 4 + rand(0, 3)), 0, Math.sin(a) * (R + 4 + rand(0, 3)));
    scene.add(t);
  }
  const bigTree = makeTree(1.6);
  scene.add(bigTree);
  const treeMats = [];
  bigTree.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.transparent = true;
      treeMats.push(o.material);
      if (o.material.emissiveIntensity === 0.9) treeLights.push(o.material);
    }
  });
  let treeAlpha = 1;
  const obstacles = [{ x: 0, z: 0, r: 1.9 }];
  [[0xd62839, 0xffd166], [0x2a9d8f, 0xffffff], [0x4361ee, 0xff4d6d], [0x9b5de5, 0xffd166]].forEach(([c, r], i) => {
    const gft = makeGift(c, r);
    const a = i * 1.7 + 0.4;
    gft.position.set(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4);
    gft.rotation.y = a;
    scene.add(gft);
  });

  // снегопад
  const SN = 700;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    snowPos[i * 3] = rand(-25, 25);
    snowPos[i * 3 + 1] = rand(0, 18);
    snowPos[i * 3 + 2] = rand(-25, 25);
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flake = document.createElement('canvas');
  flake.width = flake.height = 32;
  const fc = flake.getContext('2d');
  const grad = fc.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  fc.fillStyle = grad;
  fc.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(flake), transparent: true, depthWrite: false }));
  scene.add(snow);

  // ---------- игрок ----------
  const deer = makeReindeer();
  deer.root.position.set(0, 0, 7);
  deer.root.rotation.y = Math.PI;
  scene.add(deer.root);
  // олень бегает на задних лапах: корпус наклонён вокруг бёдер, задние ноги вертикальны
  const UP = 1.15;
  deer.g.rotation.x = -UP;
  deer.g.updateMatrix();
  const hipRot = new THREE.Vector3(0, 0.9, -0.45).applyMatrix4(deer.g.matrix);
  const basePos = new THREE.Vector3(0, 0.9, 0.1).sub(hipRot);
  deer.g.position.copy(basePos);
  deer.g.updateMatrix();
  deer.root.add(deer.bat);
  deer.bat.position.copy(new THREE.Vector3(0.45, 1.2, 0.35).applyMatrix4(deer.g.matrix));
  const player = { vx: 0, vz: 0, kx: 0, kz: 0, yaw: Math.PI, stun: 0, swing: 0, cd: 0, hitDone: true, run: 0, hp: DEER_HP, inv: 0, hurt: 0, dashCd: 0, dashT: 0 };

  // ---------- пингвины ----------
  const labels = $('.g-labels');
  const peng = [0, 1, 2].map((i) => {
    const m = makePenguin(i);
    const a = (i / 3) * TAU - Math.PI / 2;
    m.root.position.set(Math.cos(a) * 8, 0, Math.sin(a) * 8);
    scene.add(m.root);
    const hp = document.createElement('div');
    hp.className = 'g-hp';
    hp.innerHTML = '<i></i>';
    const tag = document.createElement('div');
    tag.className = 'g-tag';
    tag.style.setProperty('--c', '#' + m.color.toString(16).padStart(6, '0'));
    tag.textContent = '???';
    labels.append(hp, tag);
    return { ...m, i, hp: PENG_HP, max: PENG_HP, hurt: 0, kx: 0, kz: 0, yaw: rand(0, TAU), target: null, retarget: 0, throwT: rand(1.2, 2.5), throwAnim: 0, volley: 1, dead: false, fall: 0, hpEl: hp, tagEl: tag, speed: 0, phase: rand(0, TAU), rage: false, dodgeT: 0 };
  });

  const fishes = [];
  const puffs = [];
  const puffGeo = new THREE.SphereGeometry(0.12, 6, 6);
  function puff(x, y, z, color = 0xffffff, n = 10, sp = 4) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puffGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      puffs.push({ m, vx: rand(-sp, sp), vy: rand(1, sp * 1.2), vz: rand(-sp, sp), life: rand(0.4, 0.8) });
    }
  }

  // mode: intro | play | dead | dance | over
  const state = { mode: 'intro', fishHits: 0, shake: 0, time: 0, deer, peng, player, deaths: 0, danceTries: 0, ambushDone: false, ambushT: 0, timeScale: 1 };
  const tracers = [];
  const tracerGeo = new THREE.BoxGeometry(0.05, 0.05, 0.8);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  window.__game = state; // для автотестов
  state.debug = { revive: () => revive(), die: () => deerDies(), ambush: (i) => startAmbush(peng[i]) };

  // ---------- управление ----------
  const input = { x: 0, z: 0, keys: {} };
  const joy = $('.g-joy'), base = $('.g-joy-base'), knob = $('.g-joy-knob');
  let joyId = null, jx0 = 0, jy0 = 0;
  const JR = 50;
  function joyDown(e) {
    if (joyId !== null || state.mode !== 'play' || e.target.closest('.g-attack, .g-dash, .g-pill, .g-modal')) return;
    if (e.clientX > window.innerWidth * 0.62 && e.clientY > window.innerHeight * 0.55) return;
    music.init();
    joyId = e.pointerId;
    jx0 = e.clientX; jy0 = e.clientY;
    base.style.left = jx0 + 'px';
    base.style.top = jy0 + 'px';
    joy.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  }
  function joyMove(e) {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - jx0, dy = e.clientY - jy0;
    const l = Math.hypot(dx, dy);
    if (l > JR) { dx *= JR / l; dy *= JR / l; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const m = Math.min(1, l / JR);
    const k = l > 6 ? m / (Math.hypot(dx, dy) || 1) : 0;
    input.x = dx * k;
    input.z = dy * k;
  }
  function joyUp(e) {
    if (e.pointerId !== joyId) return;
    joyId = null;
    input.x = input.z = 0;
    joy.classList.remove('on');
  }
  // Telegram / iOS: не даём пальцу скроллить страницу и тянуть окно браузера —
  // иначе система перехватывает жест и джойстик «отпускается» (pointercancel)
  const noScroll = (e) => { if (e.cancelable) e.preventDefault(); };
  root.addEventListener('touchmove', noScroll, { passive: false });
  root.addEventListener('gesturestart', noScroll, { passive: false });
  root.addEventListener('dblclick', noScroll);
  root.addEventListener('contextmenu', noScroll); // долгое нажатие (длинные плитки) не вызывает меню
  document.documentElement.style.overscrollBehavior = 'none';
  root.addEventListener('pointerdown', joyDown);
  window.addEventListener('pointermove', joyMove);
  window.addEventListener('pointerup', joyUp);
  window.addEventListener('pointercancel', joyUp);
  const atk = $('.g-attack');
  atk.addEventListener('pointerdown', (e) => { e.preventDefault(); attack(); atk.classList.add('down'); });
  atk.addEventListener('pointerup', () => atk.classList.remove('down'));
  atk.addEventListener('pointerleave', () => atk.classList.remove('down'));
  const dashBtn = $('.g-dash');
  dashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); dash(); });
  const onKey = (e) => {
    if (state.mode === 'dance') return;
    const down = e.type === 'keydown';
    input.keys[e.code] = down;
    if (down && (e.code === 'Space' || e.code === 'KeyJ')) { e.preventDefault(); attack(); }
    if (down && !e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK')) { e.preventDefault(); dash(); }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  const muteBtn = $('.g-mute');
  const syncMute = () => (muteBtn.textContent = music.enabled ? '🔊' : '🔇');
  syncMute();
  muteBtn.onclick = () => { music.setEnabled(!music.enabled); syncMute(); };

  function begin() {
    $('.g-sound').hidden = true;
    state.mode = 'play';
    music.play('battle', { rate: 1 });
    setTimeout(() => $('.g-hint').classList.add('off'), 3500);
  }
  // всплывашка: просим включить звук — без него весь прикол пропадает
  $('.g-go').onclick = () => {
    music.init();
    $('.g-intro').hidden = true;
    $('.g-sound').hidden = false;
    music.fx(523, 1047, 0.3, 'triangle', 0.08); // проверочный «дзынь»
  };
  $('.g-sound-on').onclick = () => { music.setEnabled(true); syncMute(); music.fx(784, 1568, 0.25, 'triangle', 0.08); begin(); };
  $('.g-sound-off').onclick = () => begin();
  $('.g-exit').onclick = () => { destroy(); opts.onExit && opts.onExit(false); };
  $('.g-done').onclick = () => { destroy(); opts.onExit && opts.onExit(true); };
  $('.g-giveup').onclick = () => { destroy(); opts.onExit && opts.onExit(false); };
  $('.g-dance').onclick = () => startDance();

  async function startDance() {
    $('.g-dead').hidden = true;
    endDeathCine();
    state.mode = 'dance';
    root.classList.add('dancing');
    state.danceTries++;
    const res = await runDance({ root, renderer, music, attempt: state.danceTries });
    if (destroyed) return;
    root.classList.remove('dancing');
    resize();
    if (res === 'pass') revive();
    else if (res === 'retry') startDance();
    else { destroy(); opts.onExit && opts.onExit(false); }
  }

  function revive() {
    endDeathCine();
    $('.g-dead').hidden = true;
    player.hp = DEER_HP * 0.5;
    player.inv = 3;
    player.stun = 0;
    updateDeerHp();
    for (const f of fishes) scene.remove(f.m);
    fishes.length = 0;
    // пингвины отходят, чтобы дать вдохнуть
    for (const p of peng) {
      p.throwT = rand(2, 3.5);
      p.throwAnim = 0;
      if (p.gun) {
        p.g.remove(p.gun);
        p.gun = null;
        floatText(p, 'Патроны кончились 🙄', 1800);
      }
      p.g.rotation.z = 0;
    }
    deer.g.rotation.set(-UP, 0, 0);
    deer.g.position.copy(basePos);
    deer.bat.visible = true;
    banner('Рудольф вернулся! 🦌🔥', 1600);
    state.mode = 'play';
    music.play('battle', { rate: 1.05 });
  }

  function updateDeerHp() {
    const pct = clamp(player.hp / DEER_HP, 0, 1);
    const bar = $('.g-bar i');
    bar.style.width = pct * 100 + '%';
    bar.style.background = pct > 0.5 ? '#06d6a0' : pct > 0.25 ? '#ffd166' : '#ff4d6d';
    root.classList.toggle('low', pct > 0 && pct <= 0.3);
    music.setRate(pct <= 0.3 ? 1.18 : pct <= 0.6 ? 1.08 : 1);
  }

  function attack() {
    music.init();
    if (state.mode !== 'play' || player.stun > 0 || player.cd > 0) return;
    player.swing = 0.34;
    player.cd = 0.42;
    player.hitDone = false;
    sfx.swing();
    let best = null, bd = 3.6;
    for (const p of peng) {
      if (p.dead) continue;
      const d = p.root.position.distanceTo(deer.root.position);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      const dx = best.root.position.x - deer.root.position.x, dz = best.root.position.z - deer.root.position.z;
      player.yaw = Math.atan2(dx, dz);
      // пингвин может увернуться
      const chance = best.rage ? 0.35 : 0.2;
      if (best.dodgeT <= 0 && Math.random() < chance) {
        const side = Math.random() < 0.5 ? -1 : 1, l = Math.hypot(dx, dz) || 1;
        best.kx = (-dz / l) * side * 11 + (dx / l) * 4;
        best.kz = (dx / l) * side * 11 + (dz / l) * 4;
        best.dodgeT = 1.4;
        floatText(best, 'Увернулся!');
        sfx.dodge();
      }
    }
  }

  // рывок: короткий бросок в сторону, ~0.35 с рыба не попадает
  function dash() {
    music.init();
    if (state.mode !== 'play' || player.stun > 0 || player.dashCd > 0) return;
    let dx = input.x, dz = input.z;
    const k = input.keys;
    if (k.KeyA || k.ArrowLeft) dx -= 1;
    if (k.KeyD || k.ArrowRight) dx += 1;
    if (k.KeyW || k.ArrowUp) dz -= 1;
    if (k.KeyS || k.ArrowDown) dz += 1;
    let l = Math.hypot(dx, dz);
    if (l < 0.2) { dx = Math.sin(player.yaw); dz = Math.cos(player.yaw); l = 1; }
    player.kx = (dx / l) * 17;
    player.kz = (dz / l) * 17;
    player.inv = Math.max(player.inv, 0.38);
    player.dashT = 0.38;
    player.dashCd = 1.2;
    dashBtn.classList.add('cd');
    setTimeout(() => dashBtn.classList.remove('cd'), 1200);
    music.fx(300, 1200, 0.18, 'sine', 0.06);
    puff(deer.root.position.x, 0.3, deer.root.position.z, 0xffffff, 10, 3);
  }

  function floatText(p, text, ms = 900) {
    const el = document.createElement('div');
    el.className = 'g-float' + (ms > 900 ? ' long' : '');
    el.textContent = text;
    labels.appendChild(el);
    el._p = p;
    setTimeout(() => el.remove(), ms);
  }

  function banner(text, ms = 2200) {
    const b = document.createElement('div');
    b.className = 'g-banner';
    b.textContent = text;
    root.appendChild(b);
    setTimeout(() => b.remove(), ms);
  }

  // ---------- засада: пингвины достают автоматы (кино-сцена) ----------
  const AMBUSH_LINES = ['Сюрприз, рогатый!', 'Плохой олень.', 'С Новым годом 🙂', 'Это за Колю!', 'Улыбнись 📸'];
  const CLOSE = 1.5; // сек. крупного плана на каждого стрелка
  const cine = $('.g-cine'), cineCap = $('.g-cine-cap');
  function caption(text, cls = '') {
    cineCap.textContent = text;
    cineCap.className = 'g-cine-cap';
    void cineCap.offsetWidth;
    cineCap.className = 'g-cine-cap on ' + cls;
  }
  function startAmbush(victim) {
    state.mode = 'ambush';
    state.ambushT = 0;
    state.ambushDone = true;
    state.victim = victim;
    victim.hp = Math.max(1, victim.hp);
    music.stop();
    for (const f of fishes) scene.remove(f.m);
    fishes.length = 0;
    input.x = input.z = 0;
    joyId = null;
    joy.classList.remove('on');
    root.classList.add('cine');
    cine.classList.add('on');
    const dpos = deer.root.position;
    const shooters = peng.filter((q) => q !== victim && !q.dead);
    state.shooters = shooters;
    shooters.forEach((q, i) => {
      // встают лицом к оленю, автомат пока за спиной
      const dx = dpos.x - q.root.position.x, dz = dpos.z - q.root.position.z;
      q.yaw = q.root.rotation.y = Math.atan2(dx, dz);
      q.g.rotation.set(0, 0, 0);
      q.g.position.set(0, 0, 0);
      q.gun = makeAK();
      q.gun.scale.setScalar(1.6);
      q.g.add(q.gun);
      q.drawAt = i * CLOSE + 0.35;
      q.cocked = false;
      q.fireT = i * 0.04;
    });
    state.fireAt = shooters.length * CLOSE + 1.1; // после крупного плана оленя
    state.deerFaceAt = shooters.length * CLOSE;
    floatText(victim, 'Ребята, давайте!', 1500);
    caption('');
    music.boom(0.55);
    music.play('drama', { rate: 1 });
    buzz([30, 60, 30]);
  }

  // кинокамера: крупный план стрелков → лицо оленя → общий план и огонь
  const camTmp = new THREE.Vector3(), lookTmp = new THREE.Vector3();
  function updateAmbush(rdt) {
    if (state.mode !== 'ambush' && !tracers.length) return;
    state.ambushT += rdt;
    const T = state.ambushT;
    const dpos = deer.root.position;
    const firing = state.mode === 'ambush' && T >= state.fireAt;
    const slow = firing && T - state.fireAt < 0.7 ? 0.35 : 1;
    const sh = state.shooters || [];
    for (const q of sh) {
      if (!q.gun) continue;
      // достаёт из-за спины: дуга сзади → вбок → вперёд
      const k = clamp((T - q.drawAt) / 0.5, 0, 1), e = 1 - Math.pow(1 - k, 3);
      q.gun.rotation.set(0, Math.PI * (1 - e), 0);
      q.gun.position.set(0.05 + Math.sin(e * Math.PI) * 0.7, 1.0 + Math.sin(e * Math.PI) * 0.25, -0.55 + e * 1.0);
      q.flippers.forEach((f) => (f.rotation.x = -1.3 * e));
      if (k >= 1 && !q.cocked && state.mode === 'ambush') {
        q.cocked = true;
        music.bang(0.03, 0.45, 3200); // клац
        music.bang(0.05, 0.45, 1800, 0.14); // клац-клац
        music.boom(0.3, 0.05);
        state.shake = 0.12;
        caption(sh.indexOf(q) === 0 ? 'АК-47' : 'АК-47 ×2', 'ak');
        floatText(q, AMBUSH_LINES[Math.floor(Math.random() * AMBUSH_LINES.length)], 1300);
      }
      q.gun.userData.flash.visible = false;
      if (firing) {
        q.fireT -= rdt * slow;
        if (q.fireT <= 0) {
          q.fireT = 0.075;
          const fl = q.gun.userData.flash;
          fl.visible = true;
          fl.scale.setScalar(rand(0.7, 1.4));
          const from = fl.getWorldPosition(new THREE.Vector3());
          const to = new THREE.Vector3(dpos.x + rand(-0.4, 0.4), rand(0.9, 2.0), dpos.z + rand(-0.4, 0.4));
          const m = new THREE.Mesh(tracerGeo, tracerMat);
          m.position.copy(from);
          m.lookAt(to);
          scene.add(m);
          tracers.push({ m, to, dir: to.clone().sub(from).normalize() });
          music.bang(0.06, 0.22, rand(900, 1600));
          q.g.position.z = -0.05;
        } else q.g.position.z *= 0.7;
      }
    }
    if (firing && !state.fireStarted) {
      state.fireStarted = true;
      caption('');
      banner('🐧 ОГОНЬ!', 1400);
      music.setRate(1.3);
      music.boom(0.5);
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.m.position.addScaledVector(tr.dir, 45 * rdt * slow);
      if (tr.m.position.distanceTo(tr.to) < 0.8 || tr.m.position.y < 0) {
        scene.remove(tr.m);
        tracers.splice(i, 1);
        if (state.mode === 'ambush') {
          player.hp -= 3;
          player.hurt = 0.08;
          state.shake = 0.3;
          puff(tr.to.x, tr.to.y, tr.to.z, Math.random() < 0.5 ? 0x9a6232 : 0xffffff, 3, 3);
          updateDeerHp();
          if (player.hp <= 0) { deerDies(); break; }
        }
      }
    }
    if (state.mode !== 'ambush') return;

    // камера
    const ci = Math.floor(T / CLOSE);
    if (T < state.deerFaceAt && sh[ci]) {
      // крупный план стрелка: лицо + автомат
      const q = sh[ci], qp = q.root.position, y = q.yaw;
      const fx = Math.sin(y), fz = Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y);
      // сбоку-спереди, чтобы был виден профиль автомата: рожок, приклад, ствол
      const dolly = 1 - ((T % CLOSE) / CLOSE) * 0.15;
      camTmp.set(qp.x + (fx * 2.3 + rx * 2.0) * dolly, 1.55, qp.z + (fz * 2.3 + rz * 2.0) * dolly);
      lookTmp.set(qp.x + fx * 0.3 + rx * 0.1, 1.2, qp.z + fz * 0.3 + rz * 0.1);
      camera.position.copy(camTmp);
      camera.lookAt(lookTmp);
    } else if (T < state.fireAt) {
      // лицо оленя 😳
      if (!state.faceShown) { state.faceShown = true; caption('😳', 'face'); music.fx(900, 300, 0.4, 'sine', 0.06); }
      // камера туда, куда смотрит морда (по направлению голова → нос)
      const head = deer.head.getWorldPosition(lookTmp);
      const dir = deer.nose.getWorldPosition(camTmp).sub(head).normalize();
      camera.position.copy(head).addScaledVector(dir, 2.1);
      camera.position.y = Math.max(camera.position.y, head.y + 0.3);
      camera.lookAt(head);
      deer.g.rotation.z = Math.sin(T * 40) * 0.03;
    } else {
      // общий план: видно и оленя, и стрелков
      let cx = dpos.x, cz = dpos.z;
      for (const q of sh) { cx += q.root.position.x; cz += q.root.position.z; }
      cx /= sh.length + 1; cz /= sh.length + 1;
      camTmp.set(cx, 14, cz + 12);
      if (!state.wideStarted) { state.wideStarted = true; camPos.copy(camera.position); }
      camPos.lerp(camTmp, Math.min(1, rdt * 3));
      camera.position.copy(camPos);
      if (state.shake > 0) camera.position.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(state.shake * 0.6));
      camera.lookAt(cx, 0.8, cz - 1);
    }
    camPos.copy(camera.position);
  }

  function strike() {
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    const px = deer.root.position.x + fx * 1.2, pz = deer.root.position.z + fz * 1.2;
    let hitAny = false;
    for (const p of peng) {
      if (p.dead) continue;
      const dx = p.root.position.x - px, dz = p.root.position.z - pz;
      if (Math.hypot(dx, dz) < 1.5) {
        hitAny = true;
        p.hp--;
        p.hurt = 0.18;
        p.kx = fx * 9; p.kz = fz * 9;
        p.throwT = Math.max(p.throwT, 0.6);
        puff(p.root.position.x, 1.4, p.root.position.z, 0xffd166, 12, 4);
        p.hpEl.firstChild.style.width = (p.hp / p.max) * 100 + '%';
        sfx.bonk();
        sfx.squeak();
        buzz(30);
        state.shake = 0.25;
        if (!p.rage && p.hp <= p.max / 2 && p.hp > 0) {
          p.rage = true;
          p.hpEl.classList.add('rage');
          floatText(p, 'ЗВЕРЕЕТ! 😡');
          for (const e of p.eyes) e.material.emissive.setHex(0xff0000);
          sfx.rage();
        }
        if (!state.ambushDone && p.hp <= 1) { startAmbush(p); return; }
        if (p.hp <= 0) kill(p);
      }
    }
    if (!hitAny) puff(px, 0.2, pz, 0xffffff, 6, 2);
  }

  async function kill(p) {
    p.dead = true;
    state.mode = 'over';
    p.tagEl.classList.add('loading');
    p.tagEl.textContent = '…';
    for (const f of fishes) scene.remove(f.m);
    fishes.length = 0;
    music.stop();
    puff(p.root.position.x, 1, p.root.position.z, 0xff4d6d, 30, 6);
    let name = null;
    for (let i = 0; i < 3 && !name; i++) {
      try { name = await opts.onKill(); } catch (e) { await new Promise((r) => setTimeout(r, 800)); }
    }
    if (destroyed) return;
    if (!name) {
      p.tagEl.textContent = 'нет связи';
      $('.g-name').textContent = 'Ошибка сети 😢';
      $('.g-result').hidden = false;
      return;
    }
    p.tagEl.classList.remove('loading');
    p.tagEl.classList.add('revealed');
    p.tagEl.textContent = name;
    sfx.win();
    setTimeout(() => !destroyed && music.play('jingle'), 1200);
    buzz([40, 60, 40, 60, 80]);
    confetti();
    setTimeout(() => {
      if (destroyed) return;
      $('.g-name').textContent = opts.acc ? opts.acc(name) : name;
      $('.g-result').hidden = false;
    }, 2200);
  }

  // ---------- кино-сцена смерти: кровь, «Это конец?», «НЕТ», Санта с неба ----------
  const drama = $('.g-drama');
  const bloodMat = new THREE.MeshBasicMaterial({ color: 0x6e0008, transparent: true, opacity: 0.92, depthWrite: false });
  const blood = new THREE.Group();
  [[0, 0, 1.3], [0.7, 0.3, 0.7], [-0.6, 0.5, 0.6], [0.2, -0.8, 0.55], [-0.9, -0.4, 0.4], [1.3, -0.5, 0.3]].forEach(([x, z, r]) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r, 20), bloodMat);
    c.rotation.x = -Math.PI / 2;
    c.position.set(x, 0.02 + r * 0.001, z);
    blood.add(c);
  });
  blood.visible = false;
  scene.add(blood);
  const santa = makeSanta();
  santa.visible = false;
  scene.add(santa);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.2, 24, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(beam);
  function dramaText(text, cls) {
    drama.textContent = text;
    drama.className = 'g-drama';
    void drama.offsetWidth;
    if (text) drama.className = 'g-drama on ' + (cls || '');
  }
  function endDeathCine() {
    root.classList.remove('cine', 'death', 'holy');
    cine.classList.remove('on');
    dramaText('');
    blood.visible = false;
    santa.visible = false;
    beam.material.opacity = 0;
    caption('');
  }
  function updateDeath(rdt) {
    const dd = state.dd;
    dd.t += rdt;
    const D = dd.t, pos = deer.root.position;
    blood.position.set(pos.x, 0, pos.z);
    blood.scale.setScalar(0.15 + Math.min(1, D / 3.5) * 0.85);
    if (!dd.q && D > 1.6) { dd.q = true; dramaText('Это конец?', 'q'); }
    if (!dd.hush && D > 3.6) { dd.hush = true; music.stop(); } // тишина перед «НЕТ»
    if (!dd.no && D > 4.3) {
      dd.no = true;
      dramaText('НЕТ.', 'no');
      root.classList.add('holy');
      state.shake = 0.4;
      music.boom(0.9);
      buzz([60, 40, 120]);
    }
    const S0 = 5.0, SD = 6.5; // Санта спускается медленно, 6.5 с
    if (!dd.santa && D > S0) {
      dd.santa = true;
      santa.visible = true;
      music.play('angel', { rate: 1 });
    }
    if (!dd.clr && D > S0 + 1.2) { dd.clr = true; dramaText(''); }
    if (dd.santa) {
      const k = Math.min(1, (D - S0) / SD), e = k * k * (3 - 2 * k);
      santa.position.set(pos.x, 16 - e * 13.4 + Math.sin(D * 1.5) * 0.1, pos.z - 0.6);
      santa.rotation.y = Math.sin(D * 0.6) * 0.25;
      santa.userData.halo.rotation.z += rdt * 2;
      beam.position.set(pos.x, 12, pos.z);
      beam.material.opacity = Math.min(0.35, (D - S0) * 0.25) * (0.85 + 0.15 * Math.sin(D * 3));
    }
    if (!dd.ask && D > S0 + SD + 0.4) {
      dd.ask = true;
      dramaText('');
      $('.g-dead').hidden = false;
    }
    // камера: низкий крупный план тела → отъезд вверх к Санте
    const a = player.yaw + 0.7 + D * 0.07;
    if (!dd.santa) {
      // сверху-сбоку, чтобы пингвины не закрывали тело
      const q = Math.min(1, D / 3);
      const r = 2.6 - q * 0.7;
      // смотрим между телом и мордой, чтобы было видно глаза павшего героя
      const hd = deer.head.getWorldPosition(camTmp);
      const lx = (pos.x + hd.x * 2) / 3, lz = (pos.z + hd.z * 2) / 3;
      camera.position.set(lx + Math.sin(a) * r, 2.9 - q * 0.6, lz + Math.cos(a) * r);
      camera.lookAt(lx, 0.4, lz);
    } else {
      // кран-камера: медленно поднимается вслед за Сантой
      const k = Math.min(1, (D - S0) / SD), e = k * k * (3 - 2 * k);
      // камера низко, смотрит вверх на Санту в луче, потом плавно отъезжает и показывает обоих
      const back = Math.min(1, (D - S0) / 2.5), b2 = back * back * (3 - 2 * back);
      const r = 1.9 + b2 * 6.2;
      camera.position.set(pos.x + Math.sin(a) * r, 1.3 + e * 2.2, pos.z + Math.cos(a) * r);
      camera.lookAt(pos.x, Math.max(2.9, santa.position.y * 0.6 + 0.5), pos.z);
    }
    if (state.shake > 0) camera.position.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(state.shake * 0.4));
    camPos.copy(camera.position);
  }

  function deerDies() {
    state.mode = 'dead';
    state.dd = { t: 0 };
    root.classList.add('cine', 'death');
    root.classList.remove('low');
    cine.classList.add('on');
    caption('');
    blood.visible = true;
    puff(deer.root.position.x, 1.0, deer.root.position.z, 0x9b0010, 30, 4);
    state.deaths++;
    state.ambushDone = true;
    state.timeScale = 1;
    for (const tr of tracers) scene.remove(tr.m);
    tracers.length = 0;
    for (const q of peng) if (q.gun) q.gun.userData.flash.visible = false;
    player.hp = 0;
    updateDeerHp();
    root.classList.remove('low');
    music.play('requiem', { rate: 1 });
    music.boom(0.8);
    buzz([100, 80, 200]);
    for (const f of fishes) scene.remove(f.m);
    fishes.length = 0;
  }

  function confetti() {
    const cols = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#fff'];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('i');
      c.className = 'g-conf';
      c.style.left = rand(0, 100) + 'vw';
      c.style.background = cols[i % cols.length];
      c.style.animationDuration = rand(1.8, 3.4) + 's';
      c.style.animationDelay = rand(0, 0.6) + 's';
      root.appendChild(c);
      setTimeout(() => c.remove(), 4200);
    }
  }

  function throwFish(p, spread = 0, big = false) {
    const s = p.root.position, t = deer.root.position;
    const T = big ? 1.15 : 0.9, G = 14;
    const sx = s.x, sy = 1.4, sz = s.z;
    const lead = p.rage ? 0.95 : 0.75;
    let tx = t.x + player.vx * T * lead + rand(-0.5, 0.5), tz = t.z + player.vz * T * lead + rand(-0.5, 0.5);
    if (spread) {
      const dx = tx - sx, dz = tz - sz, l = Math.hypot(dx, dz) || 1;
      tx += (-dz / l) * spread;
      tz += (dx / l) * spread;
    }
    const f = makeFish();
    if (big) f.scale.setScalar(1.8);
    f.position.set(sx, sy, sz);
    scene.add(f);
    fishes.push({ m: f, vx: (tx - sx) / T, vy: (1.0 - sy + 0.5 * G * T * T) / T, vz: (tz - sz) / T, g: G, life: 3, dmg: big ? BIG_FISH_DMG : FISH_DMG, big });
    sfx.throw();
  }

  function slapPlayer(f) {
    state.fishHits++;
    const l = Math.hypot(f.vx, f.vz) || 1;
    player.kx = (f.vx / l) * (f.big ? 10 : 7);
    player.kz = (f.vz / l) * (f.big ? 10 : 7);
    player.stun = f.big ? 0.8 : 0.5;
    player.hp -= f.dmg;
    player.inv = 0.35;
    player.hurt = 0.2;
    state.shake = f.big ? 0.5 : 0.35;
    sfx.slap();
    buzz(60);
    updateDeerHp();
    const sl = $('.g-slap'), fl = $('.g-flash');
    sl.textContent = f.big ? `🐟 БАЦ! -${f.dmg}` : `🐟 Шлёп! -${f.dmg}`;
    sl.classList.remove('on'); fl.classList.remove('on');
    void sl.offsetWidth;
    sl.classList.add('on'); fl.classList.add('on');
    puff(deer.root.position.x, 1.5, deer.root.position.z, 0x7fb8e0, 10, 3);
    if (player.hp <= 0) deerDies();
  }

  function pushOut(pos, r) {
    for (const o of obstacles) {
      const dx = pos.x - o.x, dz = pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
      if (d < min && d > 0.0001) { pos.x = o.x + (dx / d) * min; pos.z = o.z + (dz / d) * min; }
    }
    const d = Math.hypot(pos.x, pos.z);
    if (d > R - r) { pos.x *= (R - r) / d; pos.z *= (R - r) / d; }
  }

  // ---------- цикл ----------
  const tmp = new THREE.Vector3();
  let raf = 0, last = performance.now(), destroyed = false, heartT = 0;
  const camPos = new THREE.Vector3(0, 11, 16);

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 62 : 50;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const onResize = () => state.mode !== 'dance' && resize();
  window.addEventListener('resize', onResize);
  resize();

  function update(dt) {
    state.time += dt;
    const t = state.time;
    const pos = deer.root.position;
    const playing = state.mode === 'play';

    // игрок
    let ix = input.x, iz = input.z;
    const k = input.keys;
    if (k.KeyA || k.ArrowLeft) ix -= 1;
    if (k.KeyD || k.ArrowRight) ix += 1;
    if (k.KeyW || k.ArrowUp) iz -= 1;
    if (k.KeyS || k.ArrowDown) iz += 1;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    const canMove = playing && player.stun <= 0;
    const SPEED = 6.2;
    player.vx = canMove ? ix * SPEED : 0;
    player.vz = canMove ? iz * SPEED : 0;
    pos.x += (player.vx + player.kx) * dt;
    pos.z += (player.vz + player.kz) * dt;
    const kd = Math.exp(-7 * dt);
    player.kx *= kd; player.kz *= kd;
    for (const p of peng) {
      const dx = pos.x - p.root.position.x, dz = pos.z - p.root.position.z, d = Math.hypot(dx, dz);
      if (d < 1.1 && d > 0.001) { pos.x += (dx / d) * (1.1 - d); pos.z += (dz / d) * (1.1 - d); }
    }
    pushOut(pos, 0.7);
    const moving = Math.hypot(player.vx, player.vz) > 0.5;
    if (moving && player.swing <= 0) player.yaw = Math.atan2(player.vx, player.vz);
    deer.root.rotation.y = lerpAngle(deer.root.rotation.y, player.yaw, Math.min(1, dt * 14));
    player.run += dt * (moving ? 14 : 0);
    if (state.mode === 'dead') {
      // валится на бок, лапки дёргаются
      const k = Math.min(1, dt * 5);
      deer.g.rotation.x += (0 - deer.g.rotation.x) * k;
      deer.g.rotation.z += (1.5 - deer.g.rotation.z) * k;
      deer.g.position.multiplyScalar(1 - k);
      deer.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 20 + i) * 0.2));
      deer.bat.visible = false;
    } else {
      // бег на задних лапах, передними машет
      const sw = moving ? Math.sin(player.run) : 0;
      deer.legs[2].rotation.x = UP + sw * 0.9;
      deer.legs[3].rotation.x = UP - sw * 0.9;
      deer.legs[0].rotation.x = UP - 0.7 - sw * 0.5;
      deer.legs[1].rotation.x = UP - 0.7 + sw * 0.5;
      deer.g.rotation.x = -UP + (moving ? 0.15 : Math.sin(t * 2) * 0.03);
      deer.g.position.set(basePos.x, basePos.y + (moving ? Math.abs(Math.sin(player.run)) * 0.14 : 0), basePos.z);
      const shot = state.mode === 'ambush' && state.ambushT > state.fireAt;
      deer.g.rotation.z = player.stun > 0 || shot ? Math.sin(t * 45) * (shot ? 0.3 : 0.15) : Math.sin(player.run * 0.5) * 0.06;
      deer.bat.visible = true;
    }
    deer.nose.material.emissiveIntensity = 0.9 + Math.sin(t * 6) * 0.4;
    player.inv -= dt;
    player.dashCd -= dt;
    player.dashT -= dt;
    player.hurt -= dt;
    const blink = player.inv > 0 && player.hurt <= 0 && player.dashT <= 0 && Math.floor(t * 12) % 2 === 0;
    deer.g.visible = !blink || state.mode !== 'play';
    for (const m of deer.mats) m.emissive.setHex(player.hurt > 0 ? 0xff2222 : 0x000000);

    // бита: покой → замах → удар
    player.cd -= dt;
    const bat = deer.bat;
    if (player.swing > 0) {
      player.swing -= dt;
      const s = 1 - player.swing / 0.34;
      if (s < 0.3) {
        const q = s / 0.3;
        bat.rotation.set(-1.1 + q * 0.9, 0.3 + q * 1.3, 0);
      } else {
        const q = Math.min(1, (s - 0.3) / 0.45);
        const e = 1 - Math.pow(1 - q, 3);
        bat.rotation.set(-0.2 + e * 0.1, 1.6 - e * 3.2, 0);
        if (!player.hitDone && q > 0.45) { player.hitDone = true; strike(); }
      }
    } else {
      bat.rotation.x += (-1.1 - bat.rotation.x) * Math.min(1, dt * 10);
      bat.rotation.y += (0.3 - bat.rotation.y) * Math.min(1, dt * 10);
    }
    player.stun -= dt;

    // сердцебиение при низком здоровье
    if (playing && player.hp <= DEER_HP * 0.3) {
      heartT -= dt;
      if (heartT <= 0) { sfx.heart(); heartT = 0.75; }
    }

    // пингвины
    for (const p of peng) {
      const pp = p.root.position;
      if (p.dead) {
        p.fall = Math.min(1, p.fall + dt * 3);
        p.g.rotation.x = (-p.fall * Math.PI) / 2;
        p.g.position.y = p.fall * 0.5;
        p.g.position.z = -p.fall * 0.3;
        continue;
      }
      if (state.mode === 'over') {
        p.g.position.y = Math.abs(Math.sin(t * 6 + p.phase)) * 0.5;
        p.flippers.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.5 + Math.sin(t * 12) * 0.4)));
        continue;
      }
      if (state.mode === 'ambush') {
        if (p === state.victim) {
          p.g.rotation.z = Math.sin(t * 8) * 0.2;
          p.flippers.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.4 + Math.sin(t * 14) * 0.4)));
        }
        p.hurt -= dt;
        for (const m of p.mats) if (!p.eyes.some((e) => e.material === m)) m.emissive.setHex(p.hurt > 0 ? 0xff2222 : 0x000000);
        continue;
      }
      if (state.mode === 'dead') {
        // окружают павшего оленя и потирают ласты
        const dx = pos.x - pp.x, dz = pos.z - pp.z, d = Math.hypot(dx, dz) || 1;
        if (d > 3.2) { pp.x += (dx / d) * 2 * dt; pp.z += (dz / d) * 2 * dt; }
        p.root.rotation.y = lerpAngle(p.root.rotation.y, Math.atan2(dx, dz), dt * 6);
        p.flippers.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.6 + Math.sin(t * 16 + i) * 0.3)));
        p.g.position.y = Math.abs(Math.sin(t * 5 + p.phase)) * 0.15;
        continue;
      }
      const dx = pp.x - pos.x, dz = pp.z - pos.z, d = Math.hypot(dx, dz);
      let mx = 0, mz = 0, sp = 0;
      if (playing) {
        if (d < 5) {
          mx = dx / d; mz = dz / d;
          const rr = Math.hypot(pp.x, pp.z);
          if (rr > R - 3) { mx += (-pp.z / rr) * (p.i % 2 ? 1 : -1) * 1.5 - (pp.x / rr) * 0.6; mz += (pp.x / rr) * (p.i % 2 ? 1 : -1) * 1.5 - (pp.z / rr) * 0.6; }
          sp = p.rage ? 5.0 : 3.8;
        } else {
          p.retarget -= dt;
          if (!p.target || p.retarget <= 0 || Math.hypot(p.target.x - pp.x, p.target.z - pp.z) < 0.6) {
            const a = rand(0, TAU), r = rand(3, R - 2);
            p.target = { x: Math.cos(a) * r, z: Math.sin(a) * r };
            p.retarget = rand(2.5, 5);
          }
          mx = p.target.x - pp.x; mz = p.target.z - pp.z;
          sp = p.rage ? 3 : 2.2;
        }
        const ml = Math.hypot(mx, mz) || 1;
        mx /= ml; mz /= ml;
        p.dodgeT -= dt;
        // бросок рыбы
        p.throwT -= dt;
        if (p.throwT <= 0 && d < 14 && d > 2.2 && player.inv <= 0) {
          p.throwAnim = 0.45;
          const calm = state.deaths > 0; // после воскрешения рыбы летят реже
          p.volley = p.rage ? (calm ? 2 : 3) : Math.random() < 0.15 ? 2 : 1;
          p.throwT = (p.rage ? rand(1.4, 2.4) : rand(1.8, 3.2)) * (calm ? 1.6 : 1);
        }
        if (p.throwAnim > 0) {
          const before = p.throwAnim;
          p.throwAnim -= dt;
          sp *= 0.2;
          p.yaw = Math.atan2(-dx, -dz);
          if (before > 0.15 && p.throwAnim <= 0.15) {
            if (p.volley >= 3) [-1.6, 0, 1.6].forEach((s) => throwFish(p, s));
            else if (p.volley === 2) [-0.8, 0.8].forEach((s) => throwFish(p, s));
            else throwFish(p, 0, Math.random() < 0.2);
          }
          p.flippers[1].rotation.x = p.throwAnim > 0.15 ? -2.5 : -2.5 + (0.15 - p.throwAnim) * 16;
        } else {
          p.flippers[1].rotation.x *= 0.85;
        }
      }
      p.speed += (sp - p.speed) * Math.min(1, dt * 5);
      pp.x += (mx * p.speed + p.kx) * dt;
      pp.z += (mz * p.speed + p.kz) * dt;
      const pk = Math.exp(-6 * dt);
      p.kx *= pk; p.kz *= pk;
      for (const o of peng) {
        if (o === p) continue;
        const ox = pp.x - o.root.position.x, oz = pp.z - o.root.position.z, od = Math.hypot(ox, oz);
        if (od < 1.2 && od > 0.001) { pp.x += (ox / od) * (1.2 - od) * 0.5; pp.z += (oz / od) * (1.2 - od) * 0.5; }
      }
      pushOut(pp, 0.6);
      if (p.throwAnim <= 0 && p.speed > 0.3) p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), Math.min(1, dt * 8));
      p.root.rotation.y = lerpAngle(p.root.rotation.y, p.yaw, Math.min(1, dt * 12));
      p.phase += dt * (4 + p.speed * 3);
      p.g.rotation.z = Math.sin(p.phase) * 0.12 * Math.min(1, p.speed / 2 + 0.2);
      p.g.position.y = Math.abs(Math.sin(p.phase)) * 0.06;
      p.flippers[0].rotation.z = 0.2 + Math.sin(p.phase) * 0.25;
      p.hurt -= dt;
      for (const m of p.mats) if (!p.eyes.some((e) => e.material === m)) m.emissive.setHex(p.hurt > 0 ? 0xff2222 : p.rage && Math.sin(t * 10) > 0.6 ? 0x440000 : 0x000000);
    }

    // рыбы
    for (let i = fishes.length - 1; i >= 0; i--) {
      const f = fishes[i];
      if (!f) continue;
      f.vy -= f.g * dt;
      f.m.position.x += f.vx * dt;
      f.m.position.y += f.vy * dt;
      f.m.position.z += f.vz * dt;
      f.m.rotation.y = Math.atan2(f.vx, f.vz);
      f.m.rotation.x += dt * 14;
      f.life -= dt;
      tmp.set(pos.x, 1.1, pos.z);
      if (playing && f.m.position.distanceTo(tmp) < (f.big ? 1.2 : 0.95) && player.inv <= 0) {
        scene.remove(f.m);
        fishes.splice(i, 1);
        slapPlayer(f);
        if (state.mode !== 'play') break;
      } else if (f.m.position.y < 0.1 || f.life <= 0) {
        puff(f.m.position.x, 0.1, f.m.position.z, 0xffffff, 6, 2);
        scene.remove(f.m);
        fishes.splice(i, 1);
      }
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i];
      q.vy -= 12 * dt;
      q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt;
      q.life -= dt;
      q.m.scale.setScalar(Math.max(0.01, q.life * 1.5));
      if (q.life <= 0 || q.m.position.y < 0) { scene.remove(q.m); puffs.splice(i, 1); }
    }

    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < SN; i++) {
      arr[i * 3 + 1] -= dt * (1.2 + (i % 5) * 0.25);
      arr[i * 3] += Math.sin(t + i) * dt * 0.3;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 18;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(pos.x, 0, pos.z);
    treeLights.forEach((m, i) => (m.emissiveIntensity = 0.5 + 0.5 * Math.sin(t * 4 + i)));

    const hidden = pos.z < 1.5 && pos.z > -7 && Math.abs(pos.x) < 3.2;
    treeAlpha += ((hidden ? 0.3 : 1) - treeAlpha) * Math.min(1, dt * 8);
    for (const m of treeMats) { m.opacity = treeAlpha; m.depthWrite = treeAlpha > 0.95; }

    // камера (при смерти наезжает ближе)
    const dead = state.mode === 'dead';
    const amb = state.mode === 'ambush';
    // в засаде камера отъезжает, чтобы были видны стрелки
    const cx = pos.x, cz = pos.z;
    state.shake = Math.max(0, state.shake - dt);
    if (!amb && !dead) {
      const want = tmp.set(cx, pos.y + (dead ? 6 : 12), cz + (dead ? 6 : 11));
      camPos.lerp(want, Math.min(1, dt * (dead ? 2 : 5)));
      camera.position.copy(camPos);
      if (state.shake > 0) camera.position.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(state.shake * 0.6));
      camera.lookAt(pos.x, 0.8, pos.z - 1);
    }
    sun.position.set(pos.x + 8, 16, pos.z + 6);
    sun.target.position.set(pos.x, 0, pos.z);
    sun.target.updateMatrixWorld();
  }

  function placeLabels() {
    const w = root.clientWidth, h = root.clientHeight;
    for (const p of peng) {
      const pp = p.root.position;
      tmp.set(pp.x, 2.55 + p.g.position.y, pp.z).project(camera);
      const hx = (tmp.x * 0.5 + 0.5) * w, hy = (-tmp.y * 0.5 + 0.5) * h;
      p._hx = hx; p._hy = hy;
      tmp.set(pp.x, 0, pp.z).project(camera);
      let nx = (tmp.x * 0.5 + 0.5) * w, ny = (-tmp.y * 0.5 + 0.5) * h + 16;
      const off = nx < 0 || nx > w || ny < 60 || ny > h;
      p.hpEl.style.display = off || p.dead ? 'none' : '';
      p.hpEl.style.transform = `translate(${hx}px, ${hy}px) translate(-50%, -50%)`;
      nx = clamp(nx, 50, w - 50);
      ny = clamp(ny, 70, h - 30);
      p.tagEl.classList.toggle('off', off);
      p.tagEl.style.transform = `translate(${nx}px, ${ny}px) translate(-50%, -50%)`;
    }
    for (const el of labels.querySelectorAll('.g-float')) {
      const p = el._p;
      el.style.left = p._hx + 'px';
      el.style.top = p._hy - 18 + 'px';
    }
  }

  function frame(now) {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    raf = requestAnimationFrame(frame);
    if (state.mode !== 'dance') {
      try {
        // смерть в замедлении
        const slow = state.mode === 'dead' && state.dd && state.dd.t < 1.6 ? 0.35 : 1;
        update(dt * slow);
        updateAmbush(dt);
        if (state.mode === 'dead') updateDeath(dt);
      } catch (e) { console.error(e); }
      renderer.render(scene, camera);
      placeLabels();
    }
  }
  raf = requestAnimationFrame(frame);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    music.stop();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', joyMove);
    window.removeEventListener('pointerup', joyUp);
    window.removeEventListener('pointercancel', joyUp);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    const d = root.querySelector('.d-wrap');
    if (d) d.remove();
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    renderer.dispose();
    root.innerHTML = '';
    root.classList.remove('low', 'dancing', 'cine');
    delete window.__game;
  }

  return { destroy };
}
