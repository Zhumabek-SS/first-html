// Мини-игра «Олень на шесте»: ритм-игра на 4 стрелки. Пингвины смотрят, хлопают и облизываются.
import * as THREE from 'three';
import { makeReindeer, makePenguin, makeFish, mesh, M, rand } from './models.js';

const LANES = [
  { key: '←', color: '#ff4d9d', codes: ['ArrowLeft', 'KeyD'] },
  { key: '↓', color: '#4cc9f0', codes: ['ArrowDown', 'KeyF'] },
  { key: '↑', color: '#06d6a0', codes: ['ArrowUp', 'KeyJ'] },
  { key: '→', color: '#ffd166', codes: ['ArrowRight', 'KeyK'] },
];
const TRAVEL = 1.35; // сек. от появления стрелки до линии
const WIN_PERFECT = 0.075, WIN_GOOD = 0.15, WIN_MISS = 0.19;
const SONG_LEN = 34; // берём первые ~34 с песни
export const PASS = 0.5; // средняя сложность: нужно 50%
const GREAT = 0.6; // от 60% — особая похвала

const MISS_LINES = [
  'Пингвины точат вилки 🍴',
  'Кто-то в зале сказал «оленина»…',
  'Публика достаёт соль и перец 🧂',
  'Шест скользкий, а пингвины голодные',
  'Санта не придёт. Санта занят.',
  'В меню: олень. Пока под вопросом.',
  'Пингвин в первом ряду повязал вторую салфетку',
];
const HIT_LINES = [
  'Пингвин кинул рыбу-чаевые 🐟',
  'Публика пускает слюни 🤤',
  'Вот это пластика!',
  'Пингвины забыли про ужин… ненадолго',
  'Рудольф, ты рождён для шеста',
  'Кто-то в зале прослезился',
];
const BUBBLE_MISS = ['🍴', '🤤', 'Ням…', 'Мы подождём', '🧂', 'Вкусненько'];
const BUBBLE_HIT = ['👏', 'ЕЩЁ!', '😍', '🐟💸', 'Браво!', 'Огонь!'];
// что пингвины кричат, когда олень хорошо танцует
const HOT_LINES = [
  'Какой грязный олень 😏', 'Да, детка!', 'Ты моя сушка 🥨', 'Ох уж эти копытца…', 'Рогатый, ты горяч 🔥',
  'Я забыл, зачем взял вилку', 'Мамочки…', 'Это лучше, чем рыба', 'Я бы тебя съел… от восторга',
  'Где мои чаевые-рыбки?!', 'Шест плачет от зависти', 'Санта, отвернись!', 'Покрути ещё рогами',
  'Ради этого я и выжил', 'Моя жена не должна это видеть', 'Ужин подождёт. Наверное.',
];
const COMBO_SHOUTS = { 5: 'КОМБО ×5 🔥', 10: 'КОМБО ×10 💃', 15: 'ГРЯЗНЫЙ ОЛЕНЬ ×15 😈', 20: 'КОМБО ×20 🤯', 30: 'ЛЕГЕНДА ШЕСТА ×30 👑', 40: 'ПИНГВИНЫ В ОБМОРОКЕ ×40', 50: '×50 ЭТО ЗАКОННО?!' };
const GREAT_ENDINGS = [
  'Как человек ты так себе, но как грязный олень — бесценен.',
  'Мама бы не гордилась. Зато пингвины — очень.',
  'Ужин отменяется: ты больше не еда, ты — развлечение.',
  'Санта уволил бы тебя из упряжки. Пингвины берут в штат.',
  'Как олень ты так себе, но как танцор шеста — машина.',
  'Пингвины скинулись тебе на рыбу. Это лучшее, что с тобой случалось.',
  'Ты не спас Рождество, но спас свою задницу. Технически — тоже подвиг.',
];

let cache = null;
async function loadSong(music) {
  if (cache) return cache;
  const [buf, chart] = await Promise.all([
    music.loadBuffer('audio/dance.mp3'),
    fetch('audio/dance.chart.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (buf && chart) {
    const dur = Math.min(SONG_LEN, buf.duration - 0.5);
    cache = { buf, duration: dur, notes: chart.notes.filter((n) => n.t < dur - 0.6), bpm: chart.bpm };
  } else {
    // запасной вариант: свой синт-трек, стрелки по нотам мелодии
    const c = music.danceChart(2);
    const order = ['A4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
    cache = { buf: null, duration: c.duration, notes: c.notes.map((n) => ({ t: n.t, lane: Math.max(0, order.indexOf(n.note)) % 4 })), bpm: 116 };
  }
  return cache;
}

export function runDance({ root, renderer, music, attempt = 1 }) {
  return new Promise(async (resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'd-wrap';
    wrap.innerHTML = `
      <div class="d-top">
        <div class="d-title">💃 Рудольф на шесте <span class="d-try">попытка ${attempt}</span></div>
        <div class="d-meter"><i></i><b style="left:${PASS * 100}%"></b></div>
        <div class="d-pct">0% <small>/ нужно ${Math.round(PASS * 100)}%</small></div>
      </div>
      <div class="d-bubbles"></div>
      <div class="d-caption">Пингвины повязали салфетки. Танцуй, или станешь ужином 🍴</div>
      <div class="d-judge"></div>
      <div class="d-combo"></div>
      <div class="d-strobe"></div>
      <div class="d-shout"></div>
      <div class="d-lanes">${LANES.map((l, i) => `<div class="d-lane" data-i="${i}"><div class="d-target" style="--c:${l.color}">${l.key}</div></div>`).join('')}</div>
      <div class="d-btns">${LANES.map((l, i) => `<button class="d-btn" data-i="${i}" style="--c:${l.color}">${l.key}</button>`).join('')}</div>
      <div class="d-count">Загрузка…</div>`;
    root.appendChild(wrap);
    const $ = (s) => wrap.querySelector(s);
    const lanesEl = $('.d-lanes');

    // ---------- сцена ----------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14081f);
    scene.fog = new THREE.Fog(0x14081f, 9, 22);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0x8a6cff, 0x220a33, 0.9));
    const top = new THREE.PointLight(0xffffff, 30, 12);
    top.position.set(0, 5.5, 2);
    scene.add(top);
    const spots = [0xff4d9d, 0x4cc9f0].map((c, i) => {
      const s = new THREE.SpotLight(c, 80, 20, 0.45, 0.5);
      s.position.set(i ? 4 : -4, 7, 3);
      s.target.position.set(0, 1, 0);
      scene.add(s, s.target);
      return s;
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40), M(0x2a1240));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const stage = mesh(new THREE.CylinderGeometry(1.8, 1.9, 0.3, 32), M(0x3a1b5c), 0, 0.15, 0, scene);
    const neon = mesh(new THREE.TorusGeometry(1.85, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff4d9d }), 0, 0.31, 0, scene);
    neon.rotation.x = Math.PI / 2;
    const pole = mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 16), new THREE.MeshPhongMaterial({ color: 0xdddddd, specular: 0xffffff, shininess: 120, emissive: 0x333333 }), 0, 3, 0, scene);
    const ball = mesh(new THREE.IcosahedronGeometry(0.4, 1), new THREE.MeshPhongMaterial({ color: 0xcccccc, specular: 0xffffff, shininess: 200, flatShading: true, emissive: 0x222244 }), 0, 5.6, 0, scene);
    // гирлянда по краю
    const bulbs = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const c = [0xff4d6d, 0xffd166, 0x4cc9f0, 0x06d6a0][i % 4];
      bulbs.push(mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: c }), Math.cos(a) * 1.92, 0.35, Math.sin(a) * 1.92, scene));
    }

    // световое шоу: ещё прожекторы и лазеры от диско-шара, разгораются с комбо
    [0xffd166, 0x06d6a0].forEach((c, i) => {
      const s = new THREE.SpotLight(c, 0, 20, 0.35, 0.5);
      s.position.set(i ? 2.5 : -2.5, 7, -3);
      s.target.position.set(0, 1, 0);
      scene.add(s, s.target);
      spots.push(s);
    });
    const lasers = new THREE.Group();
    lasers.position.set(0, 5.6, 0);
    scene.add(lasers);
    const laserCols = [0xff4d9d, 0x4cc9f0, 0x06d6a0, 0xffd166, 0xb388ff, 0xff4d6d, 0x4cc9f0, 0xffd166];
    laserCols.forEach((c, i) => {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / laserCols.length) * Math.PI * 2;
      pivot.rotation.z = 0.9 + (i % 2) * 0.35;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 12, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = -6;
      pivot.add(beam);
      lasers.add(pivot);
    });
    const laserMats = lasers.children.map((p) => p.children[0].material);
    let heat = 0; // 0..1 — накал шоу

    // олень
    const deer = makeReindeer();
    deer.bat.visible = false;
    const orbit = new THREE.Group();
    orbit.position.y = 0.3;
    scene.add(orbit);
    const holder = new THREE.Group();
    holder.position.set(0, 0, 0.75);
    orbit.add(holder);
    holder.add(deer.root);
    deer.root.rotation.order = 'YXZ';
    // красная шапочка для образа
    const cap = mesh(new THREE.ConeGeometry(0.22, 0.45, 12), M(0xd62839), 0, 0.42, 0, deer.head);
    cap.rotation.z = 0.4;
    mesh(new THREE.SphereGeometry(0.07, 8, 8), M(0xffffff), 0.17, 0.6, 0, deer.head);

    // публика
    const crowdPos = [[-2.3, 1.7], [2.3, 1.7], [1.4, -2.6]];
    const crowd = crowdPos.map(([x, z], i) => {
      const p = makePenguin(i);
      p.root.position.set(x, 0, z);
      p.root.rotation.y = Math.atan2(-x, -z);
      // салфетка и вилка
      const bib = mesh(new THREE.ConeGeometry(0.28, 0.42, 3), M(0xffffff), 0, 1.05, 0.42, p.g);
      bib.rotation.x = Math.PI;
      bib.scale.z = 0.3;
      const fork = new THREE.Group();
      fork.position.set(0.08, -0.55, 0.12);
      p.flippers[1].add(fork);
      mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), M(0xcfd6e6), 0, 0.15, 0, fork);
      for (const dx of [-0.05, 0, 0.05]) mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), M(0xcfd6e6), dx, 0.52, 0, fork);
      scene.add(p.root);
      const bub = document.createElement('div');
      bub.className = 'd-bubble';
      $('.d-bubbles').appendChild(bub);
      return { ...p, bub, bubT: 0, greed: 0, clap: 0 };
    });

    const tips = [];

    // ---------- раскладка ----------
    function resize() {
      const w = root.clientWidth, h = root.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 60 : 45;
      // сцену поднимаем в верхнюю часть экрана, низ занимают стрелки
      if (w > h && h < 500) camera.setViewOffset(w, h, w * 0.23, 0, w, h);
      else camera.setViewOffset(w, h, 0, h * 0.2, w, h);
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();
    camera.position.set(0, 4.2, 9.6);
    camera.lookAt(0, 1.7, 0);

    // ---------- состояние ----------
    const song = await loadSong(music);
    const ctx = music.init();
    const notes = song.notes.map((n) => ({ ...n, el: null, done: false }));
    const total = notes.length;
    let score = 0, combo = 0, maxCombo = 0, judged = 0;
    let move = null; // текущий танцевальный приём
    let spin = 0, spinTarget = 0, faceAway = 0;
    let destroyed = false, finished = false;
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const t0 = ctx.currentTime + 3.3;
    if (song.buf) music.playBuffer(song.buf, t0, 0, song.duration);
    else music.play('dance', { at: t0, loop: true });
    const beatLen = 60 / song.bpm;
    const songTime = () => ctx.currentTime - t0 - lat;

    let captionT = 0;
    function caption(text) {
      const c = $('.d-caption');
      c.textContent = text;
      c.classList.remove('on');
      void c.offsetWidth;
      c.classList.add('on');
      captionT = 2.5;
    }
    function judge(text, cls) {
      const j = $('.d-judge');
      j.textContent = text;
      j.className = 'd-judge on ' + cls;
      void j.offsetWidth;
    }
    function bubble(p, text) {
      p.bub.textContent = text;
      p.bubT = 1.8;
    }
    function updateMeter() {
      const pct = total ? score / total : 0;
      $('.d-meter i').style.width = Math.min(100, pct * 100) + '%';
      $('.d-meter').classList.toggle('ok', pct >= PASS);
      $('.d-pct').innerHTML = `${Math.round(pct * 100)}% <small>/ нужно ${Math.round(PASS * 100)}%</small>`;
      const cEl = $('.d-combo');
      if (combo >= 2) {
        cEl.innerHTML = `<b>×${combo}</b><span>комбо</span>`;
        cEl.className = 'd-combo on t' + Math.min(4, Math.floor(combo / 5));
        cEl.style.animation = 'none';
        void cEl.offsetWidth;
        cEl.style.animation = '';
      } else cEl.className = 'd-combo';
    }

    function doMove(lane, ok) {
      if (!ok) { move = { type: 'slip', t: 0, dur: 0.7 }; return; }
      if (lane === 0) { spinTarget -= Math.PI / 2; move = { type: 'spin', t: 0, dur: 0.35 }; }
      if (lane === 3) { spinTarget += Math.PI / 2; move = { type: 'spin', t: 0, dur: 0.35 }; }
      if (lane === 1) move = { type: 'twerk', t: 0, dur: 0.45 };
      if (lane === 2) move = { type: 'climb', t: 0, dur: 0.5 };
    }

    function hit(lane) {
      if (finished || destroyed) return;
      const now = songTime();
      const btn = wrap.querySelectorAll('.d-btn')[lane];
      btn.classList.add('down');
      setTimeout(() => btn.classList.remove('down'), 90);
      let best = null;
      for (const n of notes) {
        if (n.done || n.lane !== lane) continue;
        const d = Math.abs(n.t - now);
        if (d <= WIN_MISS && (!best || d < Math.abs(best.t - now))) best = n;
        if (n.t - now > WIN_MISS) break;
      }
      if (!best) return; // пустое нажатие не штрафуем
      const d = Math.abs(best.t - now);
      best.done = true;
      judged++;
      if (best.el) { best.el.classList.add('hit'); const el = best.el; setTimeout(() => el.remove(), 200); best.el = null; }
      if (d <= WIN_PERFECT) {
        score += 1; combo++;
        judge('ИДЕАЛЬНО!', 'perfect');
        music.fx(880, 1320, 0.08, 'triangle', 0.05);
        if (Math.random() < 0.35) tipFish();
        if (Math.random() < 0.25) bubble(crowd[Math.floor(Math.random() * 3)], BUBBLE_HIT[Math.floor(Math.random() * BUBBLE_HIT.length)]);
        if (combo > 0 && combo % 10 === 0) caption(HIT_LINES[Math.floor(Math.random() * HIT_LINES.length)]);
        doMove(lane, true);
      } else if (d <= WIN_GOOD) {
        score += 0.6; combo++;
        judge('НОРМ', 'good');
        doMove(lane, true);
      } else {
        miss();
        return;
      }
      maxCombo = Math.max(maxCombo, combo);
      if (combo >= 3 && Math.random() < 0.3) hot();
      if (COMBO_SHOUTS[combo]) shout(COMBO_SHOUTS[combo]);
      updateMeter();
    }

    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    function hot() {
      const free = crowd.filter((p) => p.bubT <= 0);
      if (free.length) bubble(pick(free), pick(HOT_LINES));
    }
    function shout(text) {
      const sh = $('.d-shout');
      sh.textContent = text;
      sh.classList.remove('on');
      void sh.offsetWidth;
      sh.classList.add('on');
      const st = $('.d-strobe');
      st.classList.remove('on');
      void st.offsetWidth;
      st.classList.add('on');
      music.fx(660, 1320, 0.25, 'square', 0.05);
      bubble(crowd[0], pick(HOT_LINES));
      bubble(crowd[1], pick(HOT_LINES));
    }

    function miss() {
      combo = 0;
      judge('МИМО', 'miss');
      music.fx(200, 90, 0.2, 'sawtooth', 0.05);
      doMove(0, false);
      for (const p of crowd) p.greed = 1;
      if (Math.random() < 0.5) bubble(crowd[Math.floor(Math.random() * 3)], BUBBLE_MISS[Math.floor(Math.random() * BUBBLE_MISS.length)]);
      if (captionT <= 0 && Math.random() < 0.5) caption(MISS_LINES[Math.floor(Math.random() * MISS_LINES.length)]);
      updateMeter();
    }

    function tipFish() {
      const p = crowd[Math.floor(Math.random() * crowd.length)];
      const f = makeFish();
      f.position.set(p.root.position.x, 1.6, p.root.position.z);
      scene.add(f);
      const tx = rand(-1.2, 1.2), tz = rand(-1.2, 1.2), T = 0.8, G = 12;
      tips.push({ m: f, vx: (tx - f.position.x) / T, vz: (tz - f.position.z) / T, vy: (0.35 - 1.6 + 0.5 * G * T * T) / T, G, life: 3, landed: false });
    }

    // ---------- ввод ----------
    wrap.querySelectorAll('.d-btn').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(Number(b.dataset.i)); });
    });
    lanesEl.addEventListener('pointerdown', (e) => {
      const lane = e.target.closest('.d-lane');
      if (lane) { e.preventDefault(); hit(Number(lane.dataset.i)); }
    });
    const onKey = (e) => {
      if (e.repeat) return;
      const i = LANES.findIndex((l) => l.codes.includes(e.code));
      if (i >= 0) { e.preventDefault(); hit(i); }
    };
    window.addEventListener('keydown', onKey);

    // ---------- цикл ----------
    let last = performance.now(), raf = 0, time = 0;
    function frame(nowMs) {
      if (destroyed) return;
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      time += dt;
      const now = songTime();

      // отсчёт
      const cnt = $('.d-count');
      if (now < 0) {
        const n = Math.ceil(-now);
        cnt.textContent = n <= 3 ? String(n) : '';
        cnt.style.display = '';
      } else if (cnt.style.display !== 'none') {
        cnt.textContent = 'ТАНЦУЙ!';
        if (now > 0.6) cnt.style.display = 'none';
      }

      // стрелки
      const laneH = lanesEl.clientHeight;
      const targetY = laneH - 46;
      const lanes = lanesEl.children;
      for (const n of notes) {
        if (n.done) continue;
        const until = n.t - now;
        if (until > TRAVEL) break;
        if (!n.el) {
          n.el = document.createElement('div');
          n.el.className = 'd-note';
          n.el.style.setProperty('--c', LANES[n.lane].color);
          n.el.textContent = LANES[n.lane].key;
          lanes[n.lane].appendChild(n.el);
        }
        const y = targetY - (until / TRAVEL) * targetY;
        n.el.style.transform = `translate(-50%, ${y - 24}px)`;
        if (until < -WIN_MISS) {
          n.done = true;
          judged++;
          n.el.classList.add('gone');
          const el = n.el;
          setTimeout(() => el.remove(), 250);
          n.el = null;
          miss();
        }
      }

      // анимация оленя
      const beat = now / beatLen;
      spin += (spinTarget - spin) * Math.min(1, dt * 10);
      orbit.rotation.y = spin;
      let tilt = -1.15, lift = 0.55, roll = Math.sin(beat * Math.PI) * 0.15, yaw = Math.PI, bodyBob = 0;
      deer.legs[0].rotation.x = -1.3 + Math.sin(beat * Math.PI * 2) * 0.2;
      deer.legs[1].rotation.x = -1.1 - Math.sin(beat * Math.PI * 2) * 0.2;
      deer.legs[2].rotation.x = deer.legs[3].rotation.x = 0.3;
      if (move) {
        move.t += dt;
        const k = Math.min(1, move.t / move.dur), s = Math.sin(k * Math.PI);
        if (move.type === 'climb') { lift += s * 1.6; tilt -= s * 1.8; }
        if (move.type === 'twerk') { yaw = Math.PI + s * Math.PI; bodyBob = Math.sin(move.t * 60) * 0.12 * s; deer.tail.scale.setScalar(1 + s); }
        if (move.type === 'spin') { roll += s * 0.6; }
        if (move.type === 'slip') { tilt = -1.15 + s * 1.3; lift = 0.55 - s * 0.35; roll = s * 0.9; }
        if (k >= 1) { move = null; deer.tail.scale.setScalar(1); }
      }
      deer.root.rotation.set(tilt, yaw, roll);
      deer.root.position.set(0, lift + bodyBob, tilt < -2 ? 0.5 : 0);
      deer.nose.material.emissiveIntensity = 1 + Math.sin(time * 10) * 0.6;

      // публика: хлопают на сильную долю, на промах тянутся вилками
      for (const p of crowd) {
        const clap = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 6;
        p.greed = Math.max(0, p.greed - dt * 0.8);
        p.flippers[0].rotation.z = -0.2 - clap * 0.9;
        p.flippers[1].rotation.z = 0.2 + clap * 0.9 - p.greed * 0.4;
        p.flippers[1].rotation.x = -p.greed * 1.6;
        p.g.rotation.x = p.greed * 0.35;
        p.g.position.y = Math.abs(Math.sin(beat * Math.PI)) * 0.08;
        for (const e of p.eyes) e.scale.setScalar(1 + p.greed * 0.8);
        p.bubT -= dt;
        p.bub.classList.toggle('on', p.bubT > 0);
      }

      // чаевые-рыбы
      for (let i = tips.length - 1; i >= 0; i--) {
        const f = tips[i];
        if (!f.landed) {
          f.vy -= f.G * dt;
          f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt;
          f.m.rotation.x += dt * 12;
          if (f.m.position.y < 0.36) { f.landed = true; f.m.position.y = 0.36; f.m.rotation.set(0, rand(0, 6), Math.PI / 2); }
        }
        f.life -= dt;
        if (f.life <= 0) { scene.remove(f.m); tips.splice(i, 1); }
      }

      // световое шоу: накал растёт с комбо
      heat += (Math.min(1, combo / 15) - heat) * Math.min(1, dt * 3);
      const pulse = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 4;
      const sp = 1 + heat * 2;
      spots[0].target.position.set(Math.sin(time * 1.3 * sp) * 2, 0, Math.cos(time * 0.9 * sp) * 2);
      spots[1].target.position.set(Math.cos(time * 1.1 * sp) * 2, 0, Math.sin(time * 1.4 * sp) * 2);
      spots[2].target.position.set(Math.sin(time * 2.1) * 1.5, 0, Math.cos(time * 1.7) * 1.5);
      spots[3].target.position.set(Math.cos(time * 1.9) * 1.5, 0, Math.sin(time * 2.3) * 1.5);
      spots[0].intensity = spots[1].intensity = 60 + heat * 90 + pulse * 40;
      spots[2].intensity = spots[3].intensity = heat * 140 * (0.5 + pulse);
      lasers.rotation.y += dt * (0.4 + heat * 2.5);
      laserMats.forEach((m, i) => (m.opacity = Math.max(0, heat - 0.15) * (0.5 + 0.5 * Math.sin(time * 6 + i))));
      floor.material.color.setHSL(heat > 0.2 ? (beat * 0.125) % 1 : 0.78, 0.5 + 0.3 * heat, 0.13 + 0.12 * heat * pulse);
      scene.background.setHSL(0.78, 0.6, 0.05 + 0.05 * heat * pulse);
      top.intensity = 30 + pulse * 25 * heat;
      ball.rotation.y += dt * 1.5;
      neon.material.color.setHSL((time * 0.15) % 1, 1, 0.6);
      bulbs.forEach((b, i) => (b.visible = (Math.floor(beat * 2) + i) % 3 !== 0));
      captionT -= dt;
      camera.position.x = Math.sin(time * 0.3) * 0.8;
      camera.lookAt(0, 1.7, 0);

      renderer.render(scene, camera);

      // пузыри над пингвинами
      const w = root.clientWidth, h = root.clientHeight, v = new THREE.Vector3();
      for (const p of crowd) {
        v.set(p.root.position.x, 2.6, p.root.position.z).project(camera);
        const bw = p.bub.offsetWidth || 60;
        const bx = Math.max(bw / 2 + 4, Math.min(w - bw / 2 - 4, (v.x * 0.5 + 0.5) * w));
        const by = Math.max(150, (-v.y * 0.5 + 0.5) * h);
        p.bub.style.transform = `translate(${bx}px, ${by}px) translate(-50%, -100%)`;
      }

      if (!finished && now > song.duration - 0.2 && notes.every((n) => n.done)) finish();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function finish() {
      finished = true;
      music.stop();
      const pct = total ? score / total : 0;
      const pass = pct >= PASS;
      const great = pct >= GREAT;
      const m = document.createElement('div');
      m.className = 'g-modal';
      m.innerHTML = pass
        ? `<div class="g-card"><div class="g-emoji">${great ? '😈🐧🔥' : '👏🐧👏'}</div><h2>${great ? 'Пингвины аплодируют стоя!' : 'Еле-еле, но сойдёт'}</h2>
           <p>${Math.round(pct * 100)}% · лучшее комбо ×${maxCombo}</p>
           <p class="d-verdict">${great ? pick(GREAT_ENDINGS) : 'Пингвины решили, что ты пока слишком тощий для ужина. Иди откормись в бою.'}</p>
           <p>Рудольф возвращается в бой с <b>50% здоровья</b>.</p>
           <button class="g-btn d-ok">В бой! 🏏</button></div>`
        : `<div class="g-card"><div class="g-emoji">🍴🐧🍴</div><h2>Публика не впечатлена</h2>
           <p>${Math.round(pct * 100)}% из нужных ${Math.round(PASS * 100)}%. Пингвины уже ищут рецепт «Оленина по-новогоднему».</p>
           <button class="g-btn d-again">Станцевать ещё раз 💃</button>
           <button class="g-btn ghost d-quit">Сдаться и уйти</button></div>`;
      wrap.appendChild(m);
      if (pass) { music.fx(523, 523, 0.3, 'triangle', 0.1); music.fx(784, 784, 0.4, 'triangle', 0.1, 0.15); }
      const done = (result) => { destroy(); resolve(result); };
      const ok = m.querySelector('.d-ok'), again = m.querySelector('.d-again'), quit = m.querySelector('.d-quit');
      if (ok) ok.onclick = () => done('pass');
      if (again) again.onclick = () => done('retry');
      if (quit) quit.onclick = () => done('quit');
    }

    function destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      music.stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      wrap.remove();
    }

    // для автотестов
    window.__dance = { hit, notes, songTime, get score() { return score; }, total, finish: () => { notes.forEach((n) => (n.done = true)); } };
  });
}
