// Мини-игра «Олениха на шесте»: 4 дорожки как в Magic Piano — плитки падают сверху,
// короткие нужно тапнуть, длинные — зажать и держать. Нажимать можно В ЛЮБОМ месте колонки.
// Олениха — в верхней половине экрана, на неё и смотрим: каждая дорожка — своё движение.
import * as THREE from 'three';
import { makePenguin, makeFish, mesh, M, rand } from './models.js';
import { makeDoe, POSES, blendPose, applyPose } from './doe.js';

const LANES = [
  { icon: '🌀', color: '#ff4d9d', codes: ['ArrowLeft', 'KeyD'], tap: 'spin', hold: 'spin' },
  { icon: '🔻', color: '#4cc9f0', codes: ['ArrowDown', 'KeyF'], tap: 'drop', hold: 'drop' },
  { icon: '💋', color: '#06d6a0', codes: ['ArrowUp', 'KeyJ'], tap: 'kiss', hold: 'invert' },
  { icon: '🍑', color: '#ffd166', codes: ['ArrowRight', 'KeyK'], tap: 'bend', hold: 'bend' },
];
const TRAVEL = 1.7; // сек. падения плитки до линии
// очень щедрые окна: можно нажать заранее, пока плитка подлетает
const EARLY = 0.32, LATE = 0.24, PERFECT = 0.1;
const MIN_GAP = 0.45; // не чаще одной плитки на долю
const SONG_LEN = 34;
export const PASS = 0.45;
const GREAT = 0.6;

// всё короткое: одна фраза за раз
const HOT_LINES = [
  'Какой грязный олень 😏', 'Да, детка!', 'Ты моя сушка 🥨', 'Ох уж эти копытца…', 'Рогатая, ты горяча 🔥',
  'Я забыл, зачем вилка', 'Мамочки…', 'Лучше, чем рыба', 'Санта, отвернись!', 'Жена не узнает 🤫',
  'Беру на ужин. И в жёны.', 'Крути, ужин, крути', 'Я плачу рыбой 🐟', 'Вот это филе…', 'Шест плачет',
];
const MISS_LINES = [
  'Вилки наготове 🍴', 'Пахнет олениной', 'Соль. Перец. Ты.', 'Упала — сочнее будет', 'Ужин сам падает 🍽',
  'Санта не спасёт', 'Кто заказал тартар?', 'Мягонькая…', 'Отбивная готова',
];
const COMBO_SHOUTS = { 5: '×5 🔥', 10: '×10 ГРЯЗНО 😈', 15: '×15 ДА, ДЕТКА', 20: '×20 🤯', 30: '×30 ЛЕГЕНДА 👑', 40: '×40 ПИНГВИНЫ В ОБМОРОКЕ', 50: '×50 ЭТО ЗАКОННО?!' };
const GREAT_ENDINGS = [
  'Как человек ты норм, но грязный олень из тебя лучше.',
  'Мама бы не гордилась. Пингвины — очень.',
  'Ты больше не ужин. Ты — десерт.',
  'Упряжка уволила. Шест — нанял.',
];

let cache = null;
// из нот песни: не чаще одной на долю, каждая 5-я — длинная (зажать)
function buildNotes(raw, beatLen, dur) {
  const base = [];
  for (const n of raw) if (n.t < dur - 0.8 && n.t > 0.8 && (!base.length || n.t - base[base.length - 1].t >= MIN_GAP)) base.push(n);
  const out = [];
  let k = 0;
  for (let i = 0; i < base.length; i++) {
    const n = base[i];
    if (k % 5 === 3 && n.t + beatLen * 2 < dur - 0.8) {
      const len = beatLen * 2;
      out.push({ t: n.t, lane: n.lane, dur: len });
      while (i + 1 < base.length && base[i + 1].t < n.t + len + 0.35) i++;
    } else out.push({ t: n.t, lane: n.lane, dur: 0 });
    k++;
  }
  return out;
}
async function loadSong(music) {
  if (cache) return cache;
  const [buf, chart] = await Promise.all([
    music.loadBuffer('audio/dance.mp3'),
    fetch('audio/dance.chart.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (buf && chart) {
    const dur = Math.min(SONG_LEN, buf.duration - 0.5);
    cache = { buf, duration: dur, notes: buildNotes(chart.notes, 60 / chart.bpm, dur), bpm: chart.bpm };
  } else {
    const c = music.danceChart(2);
    const order = ['A4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
    const raw = c.notes.map((n) => ({ t: n.t, lane: Math.max(0, order.indexOf(n.note)) % 4 }));
    cache = { buf: null, duration: c.duration, notes: buildNotes(raw, 60 / 116, c.duration), bpm: 116 };
  }
  return cache;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ease = (k) => (k < 0.2 ? k / 0.2 : k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1);

export function runDance({ root, renderer, music, attempt = 1 }) {
  return new Promise(async (resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'd-wrap';
    wrap.innerHTML = `
      <div class="d-top">
        <span class="d-try">💃 #${attempt}</span>
        <div class="d-meter"><i></i><b style="left:${PASS * 100}%"></b></div>
        <span class="d-pct">0%</span>
        <span class="d-combo"></span>
      </div>
      <div class="d-say"></div>
      <div class="d-strobe"></div>
      <div class="d-lanes">
        ${LANES.map((l, i) => `<div class="d-col" style="--c:${l.color};left:${i * 25}%"></div>`).join('')}
        <div class="d-clip"></div>
        <div class="d-line"></div>
        ${LANES.map((l, i) => `<div class="d-pad" style="--c:${l.color};left:${i * 25}%">${l.icon}</div>`).join('')}
      </div>
      <div class="d-help">Тапай плитки, длинные — <b>держи</b>. Жми в любом месте колонки</div>
      <div class="d-count">Загрузка…</div>`;
    root.appendChild(wrap);
    const $ = (s) => wrap.querySelector(s);
    const lanesEl = $('.d-lanes'), clip = $('.d-clip'), line = $('.d-line');
    const cols = [...wrap.querySelectorAll('.d-col')], pads = [...wrap.querySelectorAll('.d-pad')];
    const countEl = $('.d-count');

    // ---------- сцена ----------
    // производительность: в танце рендерим в 1x — иначе на Android лагает
    const prevPR = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14081f);
    scene.fog = new THREE.Fog(0x14081f, 9, 22);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0x8a6cff, 0x220a33, 0.9));
    const top = new THREE.PointLight(0xffffff, 30, 12);
    top.position.set(0, 5.5, 3);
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
    mesh(new THREE.CylinderGeometry(1.8, 1.9, 0.3, 32), M(0x3a1b5c), 0, 0.15, 0, scene);
    const neon = mesh(new THREE.TorusGeometry(1.85, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff4d9d }), 0, 0.31, 0, scene);
    neon.rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 16), new THREE.MeshPhongMaterial({ color: 0xdddddd, specular: 0xffffff, shininess: 120, emissive: 0x333333 }), 0, 3, 0, scene);
    const ball = mesh(new THREE.IcosahedronGeometry(0.4, 1), new THREE.MeshPhongMaterial({ color: 0xcccccc, specular: 0xffffff, shininess: 200, flatShading: true, emissive: 0x222244 }), 0, 5.6, 0, scene);
    const bulbs = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const c = [0xff4d6d, 0xffd166, 0x4cc9f0, 0x06d6a0][i % 4];
      bulbs.push(mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: c }), Math.cos(a) * 1.92, 0.35, Math.sin(a) * 1.92, scene));
    }
    // световое шоу: ещё прожекторы и лазеры, разгораются с комбо
    const lasers = new THREE.Group();
    lasers.position.set(0, 5.6, 0);
    scene.add(lasers);
    [0xff4d9d, 0x4cc9f0, 0x06d6a0, 0xffd166, 0xb388ff, 0xff4d6d, 0x4cc9f0, 0xffd166].forEach((c, i, arr) => {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / arr.length) * Math.PI * 2;
      pivot.rotation.z = 0.9 + (i % 2) * 0.35;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 12, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = -6;
      pivot.add(beam);
      lasers.add(pivot);
    });
    const laserMats = lasers.children.map((p) => p.children[0].material);
    let heat = 0; // 0..1 — накал шоу

    // олениха: вращается вокруг шеста (orbit), правой рукой держится за шест
    const doe = makeDoe();
    const orbit = new THREE.Group();
    orbit.position.y = 0.3;
    scene.add(orbit);
    const holder = new THREE.Group();
    holder.position.set(0.42, 0, 0.12);
    orbit.add(holder);
    holder.add(doe.root);

    // публика: два пингвина у сцены спереди (видно краем), один сзади
    const crowdPos = [[-1.8, 1.2], [2.3, 0.5], [-1.5, -1.9]];
    const crowd = crowdPos.map(([x, z], i) => {
      const p = makePenguin(i);
      p.root.position.set(x, 0, z);
      p.root.rotation.y = Math.atan2(-x, -z);
      const bib = mesh(new THREE.ConeGeometry(0.28, 0.42, 3), M(0xffffff), 0, 1.05, 0.42, p.g);
      bib.rotation.x = Math.PI;
      bib.scale.z = 0.3;
      const fork = new THREE.Group();
      fork.position.set(0.08, -0.55, 0.12);
      p.flippers[1].add(fork);
      mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), M(0xcfd6e6), 0, 0.15, 0, fork);
      for (const dx of [-0.05, 0, 0.05]) mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), M(0xcfd6e6), dx, 0.52, 0, fork);
      scene.add(p.root);
      return { ...p, greed: 0 };
    });
    const tips = [];

    // ---------- раскладка ----------
    // портрет: олениха сверху, дорожки снизу; альбом: олениха слева, дорожки справа
    const FOCUS = new THREE.Vector3(0.3, 1.55, 0);
    let W = 1, H = 1, fieldTop = 0, hitY = 0, speed = 200, tapH = 50, laneLeft = 0, laneW = 1;
    function resize() {
      W = root.clientWidth; H = root.clientHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      const portrait = W < H * 1.1;
      camera.fov = portrait ? 56 : 46;
      let fx, fy;
      if (portrait) {
        laneLeft = 0; laneW = W;
        fieldTop = Math.round(H * 0.5);
        hitY = Math.round(H - Math.max(64, H * 0.11));
        fx = W / 2; fy = H * 0.29;
      } else {
        laneLeft = Math.round(W * 0.52); laneW = W - laneLeft;
        fieldTop = 0;
        hitY = Math.round(H - Math.max(54, H * 0.15));
        fx = W * 0.26; fy = H * 0.5;
      }
      lanesEl.style.left = laneLeft + 'px';
      lanesEl.style.width = laneW + 'px';
      clip.style.top = fieldTop + 'px';
      clip.style.height = hitY - fieldTop + 'px';
      line.style.top = hitY + 'px';
      pads.forEach((p) => { p.style.top = hitY + 'px'; p.style.height = H - hitY + 'px'; });
      speed = (hitY - fieldTop) / TRAVEL;
      tapH = Math.round(Math.max(40, Math.min(70, speed * 0.24)));
      camera.clearViewOffset();
      camera.setViewOffset(W, H, W / 2 - fx, H / 2 - fy, W, H);
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    // ---------- состояние ----------
    const song = await loadSong(music);
    const ctx = music.init();
    const notes = song.notes.map((n) => ({ ...n, el: null, done: false, holding: false }));
    const total = notes.length;
    let score = 0, combo = 0, maxCombo = 0;
    let move = null;
    let spin = 0, spinTarget = 0, winkT = 0;
    let destroyed = false, finished = false;
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const t0 = ctx.currentTime + 3.3;
    if (song.buf) music.playBuffer(song.buf, t0, 0, song.duration);
    else music.play('dance', { at: t0, loop: true });
    const beatLen = 60 / song.bpm;
    const songTime = () => ctx.currentTime - t0 - lat;

    let sayT = 0;
    function say(text, big = false) {
      if (!big && sayT > 0) return;
      const el = $('.d-say');
      el.textContent = text;
      el.className = 'd-say';
      void el.offsetWidth;
      el.className = 'd-say on' + (big ? ' big' : '');
      sayT = big ? 1.4 : 1.7;
    }
    function updateMeter(pop) {
      const pct = total ? score / total : 0;
      $('.d-meter i').style.width = Math.min(100, pct * 100) + '%';
      $('.d-meter').classList.toggle('ok', pct >= PASS);
      $('.d-pct').textContent = Math.round(pct * 100) + '%';
      const cEl = $('.d-combo');
      cEl.textContent = combo >= 2 ? '×' + combo : '';
      cEl.className = 'd-combo t' + Math.min(4, Math.floor(combo / 5));
      if (pop && combo >= 2) { void cEl.offsetWidth; cEl.classList.add('pop'); }
    }
    function flashPad(lane, cls) {
      const p = pads[lane];
      p.classList.remove('perfect', 'good', 'miss');
      void p.offsetWidth;
      p.classList.add(cls);
    }
    // 💋 и сердечки вылетают от оленихи (анимирует браузер)
    const hv = new THREE.Vector3();
    function emote(ch) {
      doe.J.head.getWorldPosition(hv).project(camera);
      const el = document.createElement('div');
      el.className = 'd-emote';
      el.textContent = ch;
      const x = (hv.x * 0.5 + 0.5) * W, y = (-hv.y * 0.5 + 0.5) * H;
      wrap.appendChild(el);
      el.animate([
        { transform: `translate(${x}px, ${y}px) scale(.4)`, opacity: 1 },
        { transform: `translate(${x + rand(-60, 60)}px, ${y - 120}px) scale(1.5)`, opacity: 0 },
      ], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
      setTimeout(() => el.remove(), 1150);
    }

    // ---------- движения оленихи ----------
    let lockPose = false;
    function startMove(lane, hold) {
      if (lockPose) return;
      const L = LANES[lane];
      const pose = hold ? L.hold : L.tap;
      if (!hold && lane === 0) spinTarget -= Math.PI;
      move = { pose, t: 0, dur: hold ? 99 : 0.6, hold, lane, twerk: pose === 'drop' || pose === 'bend' };
      if (pose === 'kiss') { emote('💋'); winkT = 0.35; }
      if (pose === 'bend' && Math.random() < 0.5) emote('🍑');
    }
    function endHoldMove() {
      if (move && move.hold) move = { ...move, hold: false, dur: 0.45, t: 0.45 * 0.7 };
    }
    function slip() {
      if (lockPose) return;
      move = { pose: 'slip', t: 0, dur: 0.8 };
    }

    // ---------- ввод: колонки целиком ----------
    const active = new Map(); // pointerId → удерживаемая нота
    function laneAt(x) { return Math.max(0, Math.min(3, Math.floor(((x - laneLeft) / laneW) * 4))); }
    function hit(lane, ts, pid = 'k' + lane) {
      if (finished || destroyed) return;
      const late = ts ? Math.min(0.25, Math.max(0, (performance.now() - ts) / 1000)) : 0;
      const now = songTime() - late;
      cols[lane].classList.add('down');
      let best = null;
      for (const n of notes) {
        if (n.done || n.holding || n.lane !== lane) continue;
        if (now >= n.t - EARLY && now <= n.t + LATE) { best = n; break; }
        if (n.t - now > EARLY) break;
      }
      if (!best) return; // пустое нажатие не штрафуем
      const q = Math.abs(best.t - now) <= PERFECT ? 1 : 0.8;
      flashPad(lane, q === 1 ? 'perfect' : 'good');
      if (q === 1) music.fx(880, 1320, 0.08, 'triangle', 0.05);
      if (best.dur) {
        best.holding = true;
        best.q = q;
        active.set(pid, best);
        if (best.el) best.el.classList.add('holding');
        startMove(lane, true);
      } else {
        best.done = true;
        score += q;
        if (best.el) { best.el.classList.add('hit'); const el = best.el; setTimeout(() => el.remove(), 200); best.el = null; }
        good();
        startMove(lane, false);
        if (q === 1 && Math.random() < 0.25) tipFish();
      }
      updateMeter(true);
    }
    function finishHold(n, now) {
      const frac = now >= n.t + n.dur - 0.25 ? 1 : Math.max(0, Math.min(1, (now - n.t) / n.dur));
      n.done = true;
      n.holding = false;
      score += 0.5 * n.q + 0.5 * frac;
      if (n.el) { n.el.classList.add('hit'); const el = n.el; setTimeout(() => el.remove(), 200); n.el = null; }
      endHoldMove();
      if (frac > 0.6) { good(); emote(pick(['🔥', '😍', '💦'])); } else { combo = 0; }
      updateMeter(true);
    }
    function release(pid) {
      const n = active.get(pid);
      active.delete(pid);
      if (n && n.holding) finishHold(n, songTime());
    }
    function good() {
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      if (COMBO_SHOUTS[combo]) shout(COMBO_SHOUTS[combo]);
      else if (combo >= 3 && Math.random() < 0.2) say('🐧 ' + pick(HOT_LINES));
    }
    function shout(text) {
      say(text, true);
      const st = $('.d-strobe');
      st.classList.remove('on');
      void st.offsetWidth;
      st.classList.add('on');
      music.fx(660, 1320, 0.25, 'square', 0.05);
    }
    function miss(lane) {
      combo = 0;
      flashPad(lane, 'miss');
      music.fx(200, 90, 0.2, 'sawtooth', 0.04);
      slip();
      for (const p of crowd) p.greed = 1;
      if (Math.random() < 0.45) say('🐧 ' + pick(MISS_LINES));
      updateMeter(false);
    }
    function tipFish() {
      const p = pick(crowd);
      const f = makeFish();
      f.position.set(p.root.position.x, 1.6, p.root.position.z);
      scene.add(f);
      const tx = rand(-1.2, 1.2), tz = rand(-1.2, 1.2), T = 0.8, G = 12;
      tips.push({ m: f, vx: (tx - f.position.x) / T, vz: (tz - f.position.z) / T, vy: (0.35 - 1.6 + 0.5 * G * T * T) / T, G, life: 3, landed: false });
    }

    lanesEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hit(laneAt(e.clientX), e.timeStamp, e.pointerId);
    });
    const onUp = (e) => {
      for (const c of cols) c.classList.remove('down');
      release(e.pointerId);
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    const onKey = (e) => {
      const i = LANES.findIndex((l) => l.codes.includes(e.code));
      if (i < 0) return;
      e.preventDefault();
      if (e.type === 'keydown') { if (!e.repeat) hit(i, e.timeStamp); }
      else { cols[i].classList.remove('down'); release('k' + i); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    // ---------- цикл ----------
    let last = performance.now(), raf = 0, time = 0;
    function frame(nowMs) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      time += dt;
      const now = songTime();

      if (now < 0) {
        const n = Math.ceil(-now);
        countEl.textContent = n <= 3 ? String(n) : '';
        countEl.style.display = '';
      } else if (countEl.style.display !== 'none') {
        countEl.textContent = 'ТАНЦУЙ!';
        if (now > 0.6) countEl.style.display = 'none';
      }

      // плитки: создаём заранее, едут сами (анимация браузера на отдельном потоке)
      for (const n of notes) {
        if (n.done) continue;
        const until = n.t - now;
        if (until > TRAVEL) break;
        if (!n.el && !n.holding && until > -LATE) {
          const h = n.dur ? Math.round(n.dur * speed) : tapH;
          const el = document.createElement('div');
          el.className = 'd-tile' + (n.dur ? ' long' : '');
          el.style.setProperty('--c', LANES[n.lane].color);
          el.style.left = `calc(${n.lane * 25}% + 4px)`;
          el.style.height = h + 'px';
          el.innerHTML = n.dur ? `<span>${LANES[n.lane].icon}</span><b>ДЕРЖИ</b>` : `<span>${LANES[n.lane].icon}</span>`;
          clip.appendChild(el);
          const L = hitY - fieldTop;
          const a = el.animate([
            { transform: `translateY(${-h}px)` },
            { transform: `translateY(${L}px)` },
          ], { duration: ((L + h) / speed) * 1000, easing: 'linear', fill: 'forwards' });
          a.currentTime = Math.max(0, (now - (n.t - TRAVEL)) * 1000);
          n.el = el;
        }
        if (n.holding) {
          if (now >= n.t + n.dur) {
            for (const [k, v] of active) if (v === n) active.delete(k);
            finishHold(n, now);
          }
        } else if (until < -LATE) {
          n.done = true;
          if (n.el) { n.el.classList.add('gone'); const el = n.el; setTimeout(() => el.remove(), 400); n.el = null; }
          miss(n.lane);
        }
      }

      // ---------- олениха ----------
      const beat = now / beatLen;
      const ph = beat * Math.PI;
      if (move && move.hold && move.pose === 'spin') spinTarget -= dt * 5; // зажата 🌀 — крутится вокруг шеста
      spin += (spinTarget - spin) * Math.min(1, dt * 7);
      orbit.rotation.y = spin + Math.sin(ph * 0.5) * 0.25;
      let p, s = 0;
      if (move) {
        move.t += dt;
        if (move.hold) s = Math.min(1, move.t / 0.15);
        else {
          const k = Math.min(1, move.t / move.dur);
          s = ease(k);
          if (k >= 1) move = null;
        }
        p = move ? blendPose(POSES.idle, POSES[move.pose], s) : blendPose(POSES.idle, POSES.idle, 0);
      } else p = blendPose(POSES.idle, POSES.idle, 0);
      const calm = 1 - s;
      const sway = Math.sin(ph), wave = (o) => Math.sin(ph * 2 - o);
      // бёдрами восьмёркой + волна телом снизу вверх
      p.hips = [p.hips[0] + wave(0) * 0.14 * calm, p.hips[1] + sway * 0.4 * calm, p.hips[2] + sway * 0.26 * calm];
      p.spine = [p.spine[0] - wave(0.8) * 0.16, p.spine[1] - sway * 0.22 * calm, p.spine[2] - sway * 0.18 * calm];
      p.chest = [p.chest[0] - wave(1.6) * 0.14, p.chest[1] + Math.sin(ph * 2) * 0.08, p.chest[2] - sway * 0.1 * calm];
      p.neck = [p.neck[0] + wave(2.4) * 0.12, p.neck[1], p.neck[2]];
      p.head = [p.head[0], p.head[1] + Math.sin(ph * 0.5) * 0.3 * calm, p.head[2] + sway * 0.18];
      p.shL = [p.shL[0], p.shL[1], p.shL[2] + Math.sin(ph * 0.5) * 0.5 * calm];
      p.thL = [p.thL[0] - Math.max(0, sway) * 0.35 * calm, p.thL[1], p.thL[2]];
      p.knL = [p.knL[0] + Math.max(0, sway) * 0.55 * calm, p.knL[1], p.knL[2]];
      if (move && move.twerk) p.hips = [p.hips[0] + Math.sin(time * 48) * 0.2 * s, p.hips[1], p.hips[2]];
      applyPose(doe, p);
      doe.J.hips.position.x = sway * 0.08 * calm;
      doe.root.position.y = p.lift;
      doe.root.rotation.z = p.flip;
      doe.root.rotation.x = p.lean;
      doe.root.rotation.y = -0.35 + p.turn + Math.sin(ph * 0.5) * 0.2 * calm;
      doe.nose.material.emissiveIntensity = 1 + Math.sin(time * 10) * 0.6;
      // подмигивание
      winkT -= dt;
      if (Math.random() < dt * 0.25) winkT = 0.3;
      doe.lids[0].rotation.x = winkT > 0 ? 1.65 : 0.75 + Math.sin(time * 1.3) * 0.08;
      doe.lids[1].rotation.x = 0.75 + Math.sin(time * 1.3) * 0.08;
      const bstep = Math.floor(beat * 2);
      doe.bulbs.forEach((b, i) => b.material.color.setHex((bstep + i) % 3 === 0 ? 0x333333 : b.userData.c));

      for (const c of crowd) {
        const clap = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 6;
        c.greed = Math.max(0, c.greed - dt * 0.8);
        c.flippers[0].rotation.z = -0.2 - clap * 0.9;
        c.flippers[1].rotation.z = 0.2 + clap * 0.9 - c.greed * 0.4;
        c.flippers[1].rotation.x = -c.greed * 1.6;
        c.g.rotation.x = c.greed * 0.35;
        c.g.position.y = Math.abs(Math.sin(ph)) * 0.08;
        for (const e of c.eyes) e.scale.setScalar(1 + c.greed * 0.8 + heat * 0.5);
      }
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

      heat += (Math.min(1, combo / 15) - heat) * Math.min(1, dt * 3);
      const pulse = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 4;
      const sp = 1 + heat * 2;
      spots[0].target.position.set(Math.sin(time * 1.3 * sp) * 2, 0, Math.cos(time * 0.9 * sp) * 2);
      spots[1].target.position.set(Math.cos(time * 1.1 * sp) * 2, 0, Math.sin(time * 1.4 * sp) * 2);
      spots[0].intensity = spots[1].intensity = 60 + heat * 120 + pulse * 50 * (0.3 + heat);
      spots[0].color.setHSL(heat > 0.3 ? (time * 0.2) % 1 : 0.92, 1, 0.6);
      lasers.rotation.y += dt * (0.4 + heat * 2.5);
      laserMats.forEach((m, i) => (m.opacity = Math.max(0, heat - 0.15) * (0.5 + 0.5 * Math.sin(time * 6 + i))));
      floor.material.color.setHSL(heat > 0.2 ? (beat * 0.125) % 1 : 0.78, 0.5 + 0.3 * heat, 0.13 + 0.12 * heat * pulse);
      scene.background.setHSL(0.78, 0.6, 0.05 + 0.05 * heat * pulse);
      top.intensity = 30 + pulse * 25 * heat;
      ball.rotation.y += dt * 1.5;
      neon.material.color.setHSL((time * 0.15) % 1, 1, 0.6);
      bulbs.forEach((b, i) => (b.visible = (bstep + i) % 3 !== 0));
      sayT -= dt;

      const zoom = move && move.pose === 'invert' ? 0.6 : 0;
      const dist = (W < H * 1.1 ? 5.8 : 5.0) + zoom - heat * 0.4;
      camera.position.set(FOCUS.x + Math.sin(time * 0.35) * 0.6, FOCUS.y + 0.3, dist);
      camera.lookAt(FOCUS);
      renderer.render(scene, camera);
      if (!finished && now > song.duration - 0.2 && notes.every((n) => n.done)) finish();
    }
    raf = requestAnimationFrame(frame);

    function finish() {
      finished = true;
      wrap.classList.add('done');
      music.stop();
      const pct = total ? score / total : 0;
      const pass = pct >= PASS;
      const great = pct >= GREAT;
      const m = document.createElement('div');
      m.className = 'g-modal';
      m.innerHTML = pass
        ? `<div class="g-card"><div class="g-emoji">${great ? '😈🐧🔥' : '👏🐧👏'}</div><h2>${great ? 'Пингвины аплодируют стоя' : 'Еле-еле, но сойдёт'}</h2>
           <p class="d-verdict">${great ? pick(GREAT_ENDINGS) : 'Пока слишком тощая для ужина.'}</p>
           <p>${Math.round(pct * 100)}% · комбо ×${maxCombo} · <b>+50% HP</b></p>
           <button class="g-btn d-ok">В бой!</button></div>`
        : `<div class="g-card"><div class="g-emoji">🍴🐧🍴</div><h2>Пингвины ищут рецепт оленины</h2>
           <p>${Math.round(pct * 100)}% из ${Math.round(PASS * 100)}%</p>
           <button class="g-btn d-again">Ещё раз 💃</button>
           <button class="g-btn ghost d-quit">Сдаться</button></div>`;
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
      renderer.setPixelRatio(prevPR);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      wrap.remove();
    }

    // для автотестов
    window.__dance = { hit, release, notes, songTime, get score() { return score; }, total, finish: () => { notes.forEach((n) => (n.done = true)); },
      pose: (name) => { lockPose = true; move = { pose: name, t: 0.2, dur: 99, hold: true, twerk: name === 'drop' || name === 'bend' }; } };
  });
}
