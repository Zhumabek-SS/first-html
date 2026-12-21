// 3D-игра «Олень против пингвинов». Собирается в game3d.bundle.js (npm run bundle).
import * as THREE from 'three';

const R = 14; // радиус арены
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * t;
};

// ---------- звук ----------
const Sfx = {
  ctx: null,
  init() {
    if (!this.ctx) try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(f1, f2, dur, type = 'sine', vol = 0.12, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  },
  swing() { this.tone(300, 120, 0.18, 'triangle', 0.08); },
  bonk() { this.tone(220, 90, 0.15, 'square', 0.1); this.tone(1400, 1800, 0.08, 'sine', 0.06, 0.02); },
  squeak() { this.tone(1200, 1900, 0.12, 'sine', 0.07, 0.05); },
  slap() { this.tone(500, 80, 0.2, 'sawtooth', 0.08); },
  throw() { this.tone(700, 400, 0.12, 'sine', 0.04); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.35, 'triangle', 0.1, i * 0.12)); },
};

const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

// ---------- модели ----------
const M = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

function makeReindeer() {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const brown = M(0x9a6232), dark = M(0x4a2c14), cream = M(0xf0dcc0), black = M(0x111111);
  const body = mesh(new THREE.CapsuleGeometry(0.45, 0.9, 6, 14), brown, 0, 1.05, 0, g);
  body.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.36, 14, 10), cream, 0, 0.95, 0.2, g).scale.set(0.9, 0.7, 1.2);
  const legs = [];
  for (const [x, z] of [[-0.25, 0.45], [0.25, 0.45], [-0.25, -0.45], [0.25, -0.45]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.9, z);
    g.add(pivot);
    mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.8, 8), brown, 0, -0.4, 0, pivot);
    mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 8), dark, 0, -0.82, 0, pivot);
    legs.push(pivot);
  }
  const neck = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 10), brown, 0, 1.5, 0.62, g);
  neck.rotation.x = 0.5;
  const head = new THREE.Group();
  head.position.set(0, 1.9, 0.85);
  g.add(head);
  mesh(new THREE.SphereGeometry(0.32, 16, 12), brown, 0, 0, 0, head);
  mesh(new THREE.SphereGeometry(0.22, 14, 10), cream, 0, -0.08, 0.26, head).scale.set(1, 0.85, 1.1);
  const nose = mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshLambertMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 1.2 }), 0, -0.02, 0.5, head);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.06, 10, 8), black, s * 0.14, 0.1, 0.26, head);
    mesh(new THREE.SphereGeometry(0.02, 6, 6), M(0xffffff), s * 0.13, 0.13, 0.31, head);
    const ear = mesh(new THREE.SphereGeometry(0.1, 8, 6), brown, s * 0.3, 0.12, -0.05, head);
    ear.scale.set(1.6, 0.6, 0.8);
    // рога
    const a = new THREE.Group();
    a.position.set(s * 0.16, 0.28, -0.05);
    a.rotation.z = -s * 0.4;
    head.add(a);
    mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.55, 6), dark, 0, 0.27, 0, a);
    const b1 = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.3, 6), dark, s * 0.1, 0.3, 0.05, a);
    b1.rotation.z = -s * 0.9;
    const b2 = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.25, 6), dark, -s * 0.07, 0.48, 0.02, a);
    b2.rotation.z = s * 0.8;
  }
  // шарф
  const scarf = mesh(new THREE.TorusGeometry(0.27, 0.08, 8, 16), M(0xd62839), 0, 1.6, 0.68, g);
  scarf.rotation.x = Math.PI / 2 + 0.5;
  mesh(new THREE.BoxGeometry(0.14, 0.4, 0.06), M(0xd62839), 0.18, 1.4, 0.9, g).rotation.z = 0.3;
  mesh(new THREE.SphereGeometry(0.12, 8, 8), cream, 0, 1.15, -0.95, g);
  // бита
  const bat = new THREE.Group();
  bat.position.set(0.5, 1.35, 0.35);
  bat.rotation.order = 'YXZ';
  g.add(bat);
  const batMesh = mesh(new THREE.CylinderGeometry(0.11, 0.045, 1.4, 10), M(0xc08a4a), 0, 0, 0.75, bat);
  batMesh.rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), M(0x222222), 0, 0, 0.06, bat).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.09, 8, 8), dark, 0, 0, 0, bat); // «копыто» держит биту
  return { root, g, legs, head, bat, nose };
}

const SCARVES = [0x2a9d8f, 0x4361ee, 0xe9c46a];

function makePenguin(i) {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const black = M(0x1d2433), white = M(0xffffff), orange = M(0xff9f1c), red = M(0xd62839);
  mesh(new THREE.SphereGeometry(0.55, 18, 14), black, 0, 0.75, 0, g).scale.set(1, 1.25, 0.95);
  mesh(new THREE.SphereGeometry(0.45, 16, 12), white, 0, 0.7, 0.24, g).scale.set(0.85, 1.12, 0.6);
  mesh(new THREE.SphereGeometry(0.38, 16, 12), black, 0, 1.55, 0, g);
  mesh(new THREE.SphereGeometry(0.28, 14, 10), white, 0, 1.52, 0.18, g).scale.set(1, 0.9, 0.7);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.06, 10, 8), M(0x000000), s * 0.12, 1.6, 0.36, g);
    mesh(new THREE.SphereGeometry(0.02, 6, 6), white, s * 0.11, 1.63, 0.41, g);
    mesh(new THREE.SphereGeometry(0.14, 10, 8), orange, s * 0.22, 0.06, 0.18, g).scale.set(1, 0.35, 1.5);
  }
  const beak = mesh(new THREE.ConeGeometry(0.09, 0.26, 10), orange, 0, 1.5, 0.46, g);
  beak.rotation.x = Math.PI / 2;
  const flippers = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.52, 1.05, 0);
    g.add(p);
    const f = mesh(new THREE.SphereGeometry(0.2, 10, 8), black, s * 0.05, -0.3, 0, p);
    f.scale.set(0.35, 1.4, 0.7);
    flippers.push(p);
  }
  // колпак Санты
  const hat = new THREE.Group();
  hat.position.set(0, 1.82, 0);
  hat.rotation.z = 0.25;
  g.add(hat);
  mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 18), white, 0, 0, 0, hat).rotation.x = Math.PI / 2;
  mesh(new THREE.ConeGeometry(0.3, 0.6, 14), red, 0, 0.32, 0, hat);
  mesh(new THREE.SphereGeometry(0.09, 8, 8), white, 0, 0.64, 0, hat);
  // шарф своего цвета, чтобы различать пингвинов
  const sc = M(SCARVES[i % SCARVES.length]);
  mesh(new THREE.TorusGeometry(0.38, 0.09, 8, 18), sc, 0, 1.2, 0, g).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.14, 0.35, 0.06), sc, 0.2, 1.02, 0.36, g).rotation.z = 0.25;
  // свои материалы для вспышки при ударе
  const mats = [];
  g.traverse((o) => {
    if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); }
  });
  return { root, g, flippers, mats, color: SCARVES[i % SCARVES.length] };
}

function makeFish() {
  const g = new THREE.Group();
  const m = M(0x7fb8e0), fin = M(0xff8c42);
  mesh(new THREE.SphereGeometry(0.22, 10, 8), m, 0, 0, 0, g).scale.set(0.6, 0.8, 1.6);
  const tail = mesh(new THREE.ConeGeometry(0.18, 0.3, 4), fin, 0, 0, -0.42, g);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(0.3, 1, 1);
  mesh(new THREE.SphereGeometry(0.04, 6, 6), M(0x000000), 0.11, 0.06, 0.2, g);
  return g;
}

function makeTree(scale = 1, lights = true) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.6, 8), M(0x6b4423), 0, 0.3, 0, g);
  const green = M(0x1f7a4d);
  for (let i = 0; i < 3; i++) {
    mesh(new THREE.ConeGeometry(1.2 - i * 0.3, 1.3, 10), green, 0, 1.0 + i * 0.7, 0, g);
    mesh(new THREE.ConeGeometry(1.15 - i * 0.3, 0.25, 10), M(0xffffff), 0, 1.6 + i * 0.7, 0, g);
  }
  mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0xffb000, emissiveIntensity: 1 }), 0, 3.2, 0, g);
  if (lights) {
    const cols = [0xff4d6d, 0xffd166, 0x4cc9f0, 0x06d6a0];
    for (let i = 0; i < 12; i++) {
      const lvl = i % 3, a = i * 2.4;
      const r = 1.0 - lvl * 0.3;
      const c = cols[i % cols.length];
      mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }), Math.cos(a) * r, 0.8 + lvl * 0.7, Math.sin(a) * r, g);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function makeGift(color, ribbon) {
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), M(color), 0, 0.3, 0, g);
  mesh(new THREE.BoxGeometry(0.72, 0.62, 0.14), M(ribbon), 0, 0.3, 0, g);
  mesh(new THREE.BoxGeometry(0.14, 0.62, 0.72), M(ribbon), 0, 0.3, 0, g);
  return g;
}

// ---------- игра ----------
export function startGame(root, opts) {
  const names = ['???', '???', '???'];
  root.innerHTML = `
    <canvas class="g-canvas"></canvas>
    <div class="g-labels"></div>
    <div class="g-hud">
      <button class="g-pill g-exit" aria-label="Выйти">✕</button>
      <div class="g-score">🐟 <b>0</b></div>
    </div>
    <div class="g-hint">Подбеги к любому пингвину и бей битой!</div>
    <div class="g-joy"><div class="g-joy-base"><div class="g-joy-knob"></div></div></div>
    <button class="g-attack" aria-label="Удар">🏏</button>
    <div class="g-flash"></div>
    <div class="g-slap">🐟 Шлёп!</div>
    <div class="g-modal g-intro">
      <div class="g-card">
        <div class="g-emoji">🦌🏏🐧</div>
        <h2>Ты — олень Рудольф</h2>
        <p>По арене бегают 3 пингвина. Под каждым спрятано имя.<br>Выбери любого и завали его битой. Когда у него закончится здоровье, увидишь имя того, кому даришь подарок.</p>
        <p class="g-small">Пингвины кидаются рыбой. Это не больно, но сбивает с ног 🐟</p>
        <p class="g-small">Управление: джойстик слева, удар справа. На компьютере: WASD + пробел.</p>
        <button class="g-btn g-go">Погнали! 🎄</button>
      </div>
    </div>
    <div class="g-modal g-result" hidden>
      <div class="g-card">
        <div class="g-emoji">🎁</div>
        <h2>Ты Тайный Санта для…</h2>
        <div class="g-name"></div>
        <p class="g-small">Тссс! Никому не говори 🤫</p>
        <button class="g-btn g-done">Готово</button>
      </div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('.g-canvas');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

  // земля, сугробы, ёлки, подарки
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
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.2;
    const t = makeTree(rand(0.9, 1.5), i % 2 === 0);
    t.position.set(Math.cos(a) * (R + 4 + rand(0, 3)), 0, Math.sin(a) * (R + 4 + rand(0, 3)));
    scene.add(t);
  }
  const bigTree = makeTree(1.6);
  scene.add(bigTree);
  // ёлка в центре полупрозрачная, когда загораживает оленя
  const treeMats = [];
  bigTree.traverse((o) => {
    if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; treeMats.push(o.material); }
  });
  let treeAlpha = 1;
  const obstacles = [{ x: 0, z: 0, r: 1.9 }];
  const giftCols = [[0xd62839, 0xffd166], [0x2a9d8f, 0xffffff], [0x4361ee, 0xff4d6d], [0x9b5de5, 0xffd166]];
  giftCols.forEach(([c, r], i) => {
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

  // игрок
  const deer = makeReindeer();
  deer.root.position.set(0, 0, 7);
  deer.root.rotation.y = Math.PI;
  scene.add(deer.root);
  const player = { vx: 0, vz: 0, kx: 0, kz: 0, yaw: Math.PI, stun: 0, swing: 0, cd: 0, hitDone: true, run: 0 };

  // пингвины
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
    tag.textContent = names[i];
    labels.append(hp, tag);
    return { ...m, i, hp: 5, max: 5, hurt: 0, kx: 0, kz: 0, yaw: rand(0, TAU), target: null, retarget: 0, throwT: rand(1.5, 3), throwAnim: 0, dead: false, fall: 0, hpEl: hp, tagEl: tag, speed: 0, phase: rand(0, TAU) };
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

  const state = { started: false, over: false, fishHits: 0, shake: 0, time: 0, deer, peng, player };
  window.__game = state; // для автотестов

  // ---------- управление ----------
  const input = { x: 0, z: 0, keys: {} };
  const joy = $('.g-joy'), base = $('.g-joy-base'), knob = $('.g-joy-knob');
  let joyId = null, jx0 = 0, jy0 = 0;
  const JR = 50;
  function joyDown(e) {
    if (joyId !== null || e.target.closest('.g-attack, .g-pill, .g-modal')) return;
    if (e.clientX > window.innerWidth * 0.62 && e.clientY > window.innerHeight * 0.55) return;
    Sfx.init();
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
  root.addEventListener('pointerdown', joyDown);
  window.addEventListener('pointermove', joyMove);
  window.addEventListener('pointerup', joyUp);
  window.addEventListener('pointercancel', joyUp);
  const atk = $('.g-attack');
  atk.addEventListener('pointerdown', (e) => { e.preventDefault(); Sfx.init(); attack(); atk.classList.add('down'); });
  atk.addEventListener('pointerup', () => atk.classList.remove('down'));
  atk.addEventListener('pointerleave', () => atk.classList.remove('down'));
  const onKey = (e) => {
    const down = e.type === 'keydown';
    input.keys[e.code] = down;
    if (down && (e.code === 'Space' || e.code === 'KeyJ')) { e.preventDefault(); Sfx.init(); attack(); }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  $('.g-go').onclick = () => { Sfx.init(); $('.g-intro').hidden = true; state.started = true; setTimeout(() => $('.g-hint').classList.add('off'), 3500); };
  $('.g-exit').onclick = () => { destroy(); opts.onExit && opts.onExit(false); };
  $('.g-done').onclick = () => { destroy(); opts.onExit && opts.onExit(true); };

  function attack() {
    if (!state.started || state.over || player.stun > 0 || player.cd > 0) return;
    player.swing = 0.34;
    player.cd = 0.42;
    player.hitDone = false;
    Sfx.swing();
    // автонаводка на ближайшего пингвина
    let best = null, bd = 3.6;
    for (const p of peng) {
      if (p.dead) continue;
      const d = p.root.position.distanceTo(deer.root.position);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      const dx = best.root.position.x - deer.root.position.x, dz = best.root.position.z - deer.root.position.z;
      player.yaw = Math.atan2(dx, dz);
    }
  }

  function strike() {
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    const px = deer.root.position.x + fx * 1.2, pz = deer.root.position.z + fz * 1.2;
    let hitAny = false;
    for (const p of peng) {
      if (p.dead) continue;
      const dx = p.root.position.x - px, dz = p.root.position.z - pz;
      if (Math.hypot(dx, dz) < 1.6) {
        hitAny = true;
        p.hp--;
        p.hurt = 0.18;
        p.kx = fx * 9; p.kz = fz * 9;
        p.throwT = Math.max(p.throwT, 0.8);
        puff(p.root.position.x, 1.4, p.root.position.z, 0xffd166, 12, 4);
        p.hpEl.firstChild.style.width = (p.hp / p.max) * 100 + '%';
        Sfx.bonk();
        Sfx.squeak();
        buzz(30);
        state.shake = 0.25;
        if (p.hp <= 0) kill(p);
      }
    }
    if (!hitAny) puff(px, 0.2, pz, 0xffffff, 6, 2);
  }

  async function kill(p) {
    p.dead = true;
    state.over = true;
    p.tagEl.classList.add('loading');
    p.tagEl.textContent = '…';
    for (const f of fishes) scene.remove(f.m);
    fishes.length = 0;
    puff(p.root.position.x, 1, p.root.position.z, 0xff4d6d, 30, 6);
    let name = null;
    for (let i = 0; i < 3 && !name; i++) {
      try { name = await opts.onKill(); } catch (e) { await new Promise((r) => setTimeout(r, 800)); }
    }
    if (!name) {
      p.tagEl.textContent = 'нет связи';
      $('.g-name').textContent = 'Ошибка сети 😢';
      $('.g-result').hidden = false;
      return;
    }
    p.tagEl.classList.remove('loading');
    p.tagEl.classList.add('revealed');
    p.tagEl.textContent = name;
    Sfx.win();
    buzz([40, 60, 40, 60, 80]);
    confetti();
    setTimeout(() => {
      if (destroyed) return;
      $('.g-name').textContent = name;
      $('.g-result').hidden = false;
    }, 2200);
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

  function throwFish(p) {
    const s = p.root.position, t = deer.root.position;
    const T = 1.05, G = 14;
    const sx = s.x, sy = 1.4, sz = s.z;
    // небольшое упреждение, но не идеальное
    const tx = t.x + player.vx * T * 0.6 + rand(-0.6, 0.6), tz = t.z + player.vz * T * 0.6 + rand(-0.6, 0.6), ty = 1.0;
    const f = makeFish();
    f.position.set(sx, sy, sz);
    scene.add(f);
    fishes.push({ m: f, vx: (tx - sx) / T, vy: (ty - sy + 0.5 * G * T * T) / T, vz: (tz - sz) / T, g: G, life: 3 });
    Sfx.throw();
  }

  function slapPlayer(f) {
    state.fishHits++;
    $('.g-score b').textContent = state.fishHits;
    const l = Math.hypot(f.vx, f.vz) || 1;
    player.kx = (f.vx / l) * 7;
    player.kz = (f.vz / l) * 7;
    player.stun = 0.55;
    state.shake = 0.35;
    Sfx.slap();
    buzz(60);
    const sl = $('.g-slap'), fl = $('.g-flash');
    sl.classList.remove('on'); fl.classList.remove('on');
    void sl.offsetWidth;
    sl.classList.add('on'); fl.classList.add('on');
    puff(deer.root.position.x, 1.5, deer.root.position.z, 0x7fb8e0, 10, 3);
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
  let raf = 0, last = performance.now(), destroyed = false;
  const camPos = new THREE.Vector3(0, 11, 16);

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // в портретном режиме чуть дальше, чтобы видеть больше арены
    camera.fov = w < h ? 62 : 50;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function update(dt) {
    state.time += dt;
    const t = state.time;
    const pos = deer.root.position;

    // игрок
    let ix = input.x, iz = input.z;
    const k = input.keys;
    if (k.KeyA || k.ArrowLeft) ix -= 1;
    if (k.KeyD || k.ArrowRight) ix += 1;
    if (k.KeyW || k.ArrowUp) iz -= 1;
    if (k.KeyS || k.ArrowDown) iz += 1;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    const canMove = state.started && player.stun <= 0;
    const SPEED = 6.2;
    player.vx = canMove ? ix * SPEED : 0;
    player.vz = canMove ? iz * SPEED : 0;
    pos.x += (player.vx + player.kx) * dt;
    pos.z += (player.vz + player.kz) * dt;
    const kd = Math.exp(-7 * dt);
    player.kx *= kd; player.kz *= kd;
    // столкновения с пингвинами
    for (const p of peng) {
      const dx = pos.x - p.root.position.x, dz = pos.z - p.root.position.z, d = Math.hypot(dx, dz);
      if (d < 1.1 && d > 0.001) { pos.x += (dx / d) * (1.1 - d); pos.z += (dz / d) * (1.1 - d); }
    }
    pushOut(pos, 0.7);
    const moving = Math.hypot(player.vx, player.vz) > 0.5;
    if (moving && player.swing <= 0) player.yaw = Math.atan2(player.vx, player.vz);
    deer.root.rotation.y = lerpAngle(deer.root.rotation.y, player.yaw, Math.min(1, dt * 14));
    player.run += dt * (moving ? 14 : 0);
    deer.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(player.run + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * 0.7 : l.rotation.x * 0.8; });
    deer.g.position.y = moving ? Math.abs(Math.sin(player.run)) * 0.12 : 0;
    deer.g.rotation.z = player.stun > 0 ? Math.sin(t * 40) * 0.15 : 0;
    deer.nose.material.emissiveIntensity = 0.9 + Math.sin(t * 6) * 0.4;
    // бита: покой → замах → удар
    player.cd -= dt;
    const bat = deer.bat;
    if (player.swing > 0) {
      player.swing -= dt;
      const s = 1 - player.swing / 0.34; // 0..1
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

    // пингвины
    for (const p of peng) {
      const pp = p.root.position;
      if (p.dead) {
        p.fall = Math.min(1, p.fall + dt * 3);
        p.g.rotation.x = -p.fall * Math.PI / 2;
        p.g.position.y = p.fall * 0.5;
        p.g.position.z = -p.fall * 0.3;
        continue;
      }
      if (state.over) {
        // радуются, что выжили
        p.g.position.y = Math.abs(Math.sin(t * 6 + p.phase)) * 0.5;
        p.flippers.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.5 + Math.sin(t * 12) * 0.4)));
        continue;
      }
      const dx = pp.x - pos.x, dz = pp.z - pos.z, d = Math.hypot(dx, dz);
      let mx = 0, mz = 0, sp = 0;
      if (state.started) {
        const low = p.hp <= 2;
        if (d < 5) {
          // убегаем от оленя, прижимаясь к центру, если упёрлись в край
          mx = dx / d; mz = dz / d;
          const rr = Math.hypot(pp.x, pp.z);
          if (rr > R - 3) { mx += (-pp.z / rr) * (p.i % 2 ? 1 : -1) * 1.5 - pp.x / rr * 0.6; mz += (pp.x / rr) * (p.i % 2 ? 1 : -1) * 1.5 - pp.z / rr * 0.6; }
          sp = low ? 4.6 : 3.6;
        } else {
          p.retarget -= dt;
          if (!p.target || p.retarget <= 0 || Math.hypot(p.target.x - pp.x, p.target.z - pp.z) < 0.6) {
            const a = rand(0, TAU), r = rand(3, R - 2);
            p.target = { x: Math.cos(a) * r, z: Math.sin(a) * r };
            p.retarget = rand(2.5, 5);
          }
          mx = p.target.x - pp.x; mz = p.target.z - pp.z;
          sp = 2.2;
        }
        const ml = Math.hypot(mx, mz) || 1;
        mx /= ml; mz /= ml;
        // бросок рыбы
        p.throwT -= dt;
        if (p.throwT <= 0 && d < 13 && d > 2.2 && player.stun <= 0) {
          p.throwAnim = 0.45;
          p.throwT = rand(2.3, 4.2);
        }
        if (p.throwAnim > 0) {
          const before = p.throwAnim;
          p.throwAnim -= dt;
          sp *= 0.2;
          p.yaw = Math.atan2(-dx, -dz);
          if (before > 0.15 && p.throwAnim <= 0.15) throwFish(p);
          const fl = p.flippers[1];
          fl.rotation.x = p.throwAnim > 0.15 ? -2.5 : -2.5 + (0.15 - p.throwAnim) * 16;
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
      const flash = p.hurt > 0;
      for (const m of p.mats) m.emissive.setHex(flash ? 0xff2222 : 0x000000);
    }

    // рыбы
    for (let i = fishes.length - 1; i >= 0; i--) {
      const f = fishes[i];
      f.vy -= f.g * dt;
      f.m.position.x += f.vx * dt;
      f.m.position.y += f.vy * dt;
      f.m.position.z += f.vz * dt;
      f.m.rotation.y = Math.atan2(f.vx, f.vz);
      f.m.rotation.x += dt * 14;
      f.life -= dt;
      tmp.set(pos.x, 1.1, pos.z);
      if (f.m.position.distanceTo(tmp) < 0.95 && player.stun <= 0) {
        slapPlayer(f);
        scene.remove(f.m);
        fishes.splice(i, 1);
      } else if (f.m.position.y < 0.1 || f.life <= 0) {
        puff(f.m.position.x, 0.1, f.m.position.z, 0xffffff, 6, 2);
        scene.remove(f.m);
        fishes.splice(i, 1);
      }
    }

    // частицы
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i];
      q.vy -= 12 * dt;
      q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt;
      q.life -= dt;
      q.m.scale.setScalar(Math.max(0.01, q.life * 1.5));
      if (q.life <= 0 || q.m.position.y < 0) { scene.remove(q.m); puffs.splice(i, 1); }
    }

    // снег вокруг камеры
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < SN; i++) {
      arr[i * 3 + 1] -= dt * (1.2 + (i % 5) * 0.25);
      arr[i * 3] += Math.sin(t + i) * dt * 0.3;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 18;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(pos.x, 0, pos.z);

    const hidden = pos.z < 1.5 && pos.z > -7 && Math.abs(pos.x) < 3.2;
    treeAlpha += ((hidden ? 0.3 : 1) - treeAlpha) * Math.min(1, dt * 8);
    for (const m of treeMats) { m.opacity = treeAlpha; m.depthWrite = treeAlpha > 0.95; }

    // камера
    const want = tmp.set(pos.x, pos.y + 12, pos.z + 11);
    camPos.lerp(want, Math.min(1, dt * 5));
    camera.position.copy(camPos);
    state.shake = Math.max(0, state.shake - dt);
    if (state.shake > 0) camera.position.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(state.shake * 0.6));
    camera.lookAt(pos.x, 0.8, pos.z - 1);
    sun.position.set(pos.x + 8, 16, pos.z + 6);
    sun.target.position.set(pos.x, 0, pos.z);
    sun.target.updateMatrixWorld();
  }

  function placeLabels() {
    const w = root.clientWidth, h = root.clientHeight;
    for (const p of peng) {
      const pp = p.root.position;
      tmp.set(pp.x, 2.55 + p.g.position.y, pp.z).project(camera);
      let hx = (tmp.x * 0.5 + 0.5) * w, hy = (-tmp.y * 0.5 + 0.5) * h;
      tmp.set(pp.x, 0, pp.z).project(camera);
      let nx = (tmp.x * 0.5 + 0.5) * w, ny = (-tmp.y * 0.5 + 0.5) * h + 16;
      const off = nx < 0 || nx > w || ny < 60 || ny > h;
      p.hpEl.style.display = off || p.dead ? 'none' : '';
      p.hpEl.style.transform = `translate(${hx}px, ${hy}px) translate(-50%, -50%)`;
      // за краем экрана имя прилипает к границе со стрелкой
      nx = clamp(nx, 50, w - 50);
      ny = clamp(ny, 70, h - 30);
      p.tagEl.classList.toggle('off', off);
      p.tagEl.style.transform = `translate(${nx}px, ${ny}px) translate(-50%, -50%)`;
    }
  }

  function frame(now) {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    placeLabels();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', joyMove);
    window.removeEventListener('pointerup', joyUp);
    window.removeEventListener('pointercancel', joyUp);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    renderer.dispose();
    root.innerHTML = '';
    delete window.__game;
  }

  return { destroy };
}
