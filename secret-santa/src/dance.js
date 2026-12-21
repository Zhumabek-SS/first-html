// Мини-игра «Олениха на шесте»: ритм-игра на 4 стрелки.
// Стрелки летят с краёв экрана к кольцам ВОКРУГ оленихи — глаз всё время на ней.
import * as THREE from 'three';
import { makePenguin, makeFish, mesh, M, rand } from './models.js';
import { makeDoe, POSES, blendPose, applyPose } from './doe.js';

const LANES = [
  { key: '←', color: '#ff4d9d', codes: ['ArrowLeft', 'KeyD'] },
  { key: '↓', color: '#4cc9f0', codes: ['ArrowDown', 'KeyF'] },
  { key: '↑', color: '#06d6a0', codes: ['ArrowUp', 'KeyJ'] },
  { key: '→', color: '#ffd166', codes: ['ArrowRight', 'KeyK'] },
];
const TRAVEL = 1.6; // сек. от появления стрелки до кольца
// окна пошире: на телефонах касание приходит с задержкой
const WIN_PERFECT = 0.1, WIN_GOOD = 0.2, WIN_MISS = 0.27;
const MIN_GAP = 0.44; // не чаще одной стрелки на долю
const SONG_LEN = 34; // берём первые ~34 с песни
export const PASS = 0.45; // средняя сложность
const GREAT = 0.6; // от 60% — особая похвала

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
async function loadSong(music) {
  if (cache) return cache;
  const [buf, chart] = await Promise.all([
    music.loadBuffer('audio/dance.mp3'),
    fetch('audio/dance.chart.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if (buf && chart) {
    const dur = Math.min(SONG_LEN, buf.duration - 0.5);
    const thin = [];
    for (const n of chart.notes) if (n.t < dur - 0.6 && n.t > 0.8 && (!thin.length || n.t - thin[thin.length - 1].t >= MIN_GAP)) thin.push(n);
    cache = { buf, duration: dur, notes: thin, bpm: chart.bpm };
  } else {
    // запасной вариант: свой синт-трек, стрелки по нотам мелодии
    const c = music.danceChart(2);
    const order = ['A4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
    cache = { buf: null, duration: c.duration, notes: c.notes.map((n) => ({ t: n.t, lane: Math.max(0, order.indexOf(n.note)) % 4 })), bpm: 116 };
  }
  return cache;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ease = (k) => (k < 0.2 ? k / 0.2 : k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1); // быстро вошла, подержала, вышла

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
      <div class="d-field">${LANES.map((l, i) => `<div class="d-rec" data-i="${i}" style="--c:${l.color}">${l.key}</div>`).join('')}</div>
      <div class="d-btns">${LANES.map((l, i) => `<button class="d-btn" data-i="${i}" style="--c:${l.color}">${l.key}</button>`).join('')}</div>
      <div class="d-count">Загрузка…</div>`;
    root.appendChild(wrap);
    const $ = (s) => wrap.querySelector(s);
    const field = $('.d-field');
    const recs = [...wrap.querySelectorAll('.d-rec')];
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

    // ---------- раскладка: крест колец вокруг оленихи ----------
    const FOCUS = new THREE.Vector3(0.3, 1.6, 0);
    let W = 1, H = 1, cx = 0, cy = 0, R = 100, ns = 50, padTop = 70, padBot = 80;
    const recPos = [];
    function resize() {
      W = root.clientWidth; H = root.clientHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      const portrait = W < H;
      camera.fov = portrait ? 58 : 42;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      padTop = 70;
      padBot = $('.d-btns').offsetHeight + 8;
      ns = Math.round(Math.max(42, Math.min(58, Math.min(W, H) * 0.13)));
      wrap.style.setProperty('--ns', ns + 'px');
      // центр креста — середина свободной зоны между верхней плашкой и кнопками
      cx = W / 2;
      cy = padTop + (H - padTop - padBot) * 0.5;
      R = Math.min(W * 0.38, (H - padTop - padBot) * 0.36, 210);
      recPos[0] = [cx - R, cy];
      recPos[1] = [cx, cy + R];
      recPos[2] = [cx, cy - R];
      recPos[3] = [cx + R, cy];
      recs.forEach((r, i) => (r.style.transform = `translate(${recPos[i][0]}px, ${recPos[i][1]}px)`));
      // камера: сдвигаем кадр так, чтобы олениха была ровно в центре креста
      camera.setViewOffset(W, H, 0, -(cy - H / 2), W, H);
      camera.updateProjectionMatrix();
    }
    // откуда вылетает стрелка: с соответствующего края экрана
    const startPos = (lane) => [[-ns, cy], [cx, H + ns], [cx, padTop - ns], [W + ns, cy]][lane];
    window.addEventListener('resize', resize);
    resize();

    // ---------- состояние ----------
    const song = await loadSong(music);
    const ctx = music.init();
    const notes = song.notes.map((n) => ({ ...n, el: null, done: false }));
    const total = notes.length;
    let score = 0, combo = 0, maxCombo = 0, judged = 0;
    let move = null; // текущий приём
    let spin = 0, spinTarget = 0;
    let destroyed = false, finished = false;
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const t0 = ctx.currentTime + 3.3;
    if (song.buf) music.playBuffer(song.buf, t0, 0, song.duration);
    else music.play('dance', { at: t0, loop: true });
    const beatLen = 60 / song.bpm;
    const songTime = () => ctx.currentTime - t0 - lat;

    // одна фраза за раз: новая не перебивает старую, пока та не дочитана (кроме выкриков комбо)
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
    function flashRec(lane, cls) {
      const r = recs[lane];
      r.classList.remove('perfect', 'good', 'miss');
      void r.offsetWidth;
      r.classList.add(cls);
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

    let lockPose = false; // для тестов поз
    function doMove(lane, ok) {
      if (lockPose) return;
      if (!ok) { move = { pose: 'slip', t: 0, dur: 0.8 }; return; }
      if (lane === 0) { spinTarget -= Math.PI; move = { pose: 'spin', t: 0, dur: 0.6 }; }
      if (lane === 3) { spinTarget += Math.PI; move = { pose: 'spin', t: 0, dur: 0.6 }; }
      if (lane === 1) move = { pose: 'drop', t: 0, dur: 0.6, twerk: true };
      if (lane === 2) move = { pose: 'invert', t: 0, dur: 0.75 };
    }

    function hit(lane, ts) {
      if (finished || destroyed) return;
      // учитываем, на сколько опоздал обработчик касания (лаги телефона)
      const late = ts ? Math.min(0.25, Math.max(0, (performance.now() - ts) / 1000)) : 0;
      const now = songTime() - late;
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
        flashRec(lane, 'perfect');
        music.fx(880, 1320, 0.08, 'triangle', 0.05);
        if (Math.random() < 0.3) tipFish();
      } else if (d <= WIN_GOOD) {
        score += 0.6; combo++;
        flashRec(lane, 'good');
      } else {
        miss(lane);
        return;
      }
      doMove(lane, true);
      maxCombo = Math.max(maxCombo, combo);
      if (COMBO_SHOUTS[combo]) shout(COMBO_SHOUTS[combo]);
      else if (combo >= 3 && Math.random() < 0.22) say('🐧 ' + pick(HOT_LINES));
      updateMeter(true);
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
      flashRec(lane, 'miss');
      music.fx(200, 90, 0.2, 'sawtooth', 0.05);
      doMove(0, false);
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

    // ---------- ввод ----------
    wrap.querySelectorAll('.d-btn').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(Number(b.dataset.i), e.timeStamp); });
    });
    const onKey = (e) => {
      if (e.repeat) return;
      const i = LANES.findIndex((l) => l.codes.includes(e.code));
      if (i >= 0) { e.preventDefault(); hit(i, e.timeStamp); }
    };
    window.addEventListener('keydown', onKey);

    // ---------- цикл ----------
    let last = performance.now(), raf = 0, time = 0;
    const pose = { ...POSES.idle };
    function frame(nowMs) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      time += dt;
      const now = songTime();

      // отсчёт
      const cnt = countEl;
      if (now < 0) {
        const n = Math.ceil(-now);
        cnt.textContent = n <= 3 ? String(n) : '';
        cnt.style.display = '';
      } else if (cnt.style.display !== 'none') {
        cnt.textContent = 'ТАНЦУЙ!';
        if (now > 0.6) cnt.style.display = 'none';
      }

      // стрелки летят от края к кольцу
      for (const n of notes) {
        if (n.done) continue;
        const until = n.t - now;
        if (until > TRAVEL) break;
        if (!n.el && until > -WIN_MISS) {
          // анимацию ведёт сам браузер (на отдельном потоке) — стрелки едут плавно даже при лагах
          n.el = document.createElement('div');
          n.el.className = 'd-note';
          n.el.style.setProperty('--c', LANES[n.lane].color);
          n.el.textContent = LANES[n.lane].key;
          field.appendChild(n.el);
          const [sx, sy] = startPos(n.lane), [tx, ty] = recPos[n.lane];
          const ox = tx + (tx - sx) * (WIN_MISS / TRAVEL), oy = ty + (ty - sy) * (WIN_MISS / TRAVEL);
          const total = TRAVEL + WIN_MISS;
          const a = n.el.animate([
            { transform: `translate(${sx}px, ${sy}px)` },
            { transform: `translate(${tx}px, ${ty}px)`, offset: TRAVEL / total },
            { transform: `translate(${ox}px, ${oy}px)` },
          ], { duration: total * 1000, easing: 'linear', fill: 'forwards' });
          a.currentTime = Math.max(0, (TRAVEL - until) * 1000);
        }
        if (until < -WIN_MISS) {
          n.done = true;
          judged++;
          n.el.classList.add('gone');
          const el = n.el;
          setTimeout(() => el.remove(), 250);
          n.el = null;
          miss(n.lane);
        }
      }

      // ---------- олениха ----------
      const beat = now / beatLen;
      const ph = beat * Math.PI;
      spin += (spinTarget - spin) * Math.min(1, dt * 7);
      orbit.rotation.y = spin + Math.sin(ph * 0.5) * 0.25;
      let p = POSES.idle, s = 0;
      if (move) {
        move.t += dt;
        const k = Math.min(1, move.t / move.dur);
        s = ease(k);
        p = blendPose(POSES.idle, POSES[move.pose], s);
        if (k >= 1) move = null;
      } else p = blendPose(POSES.idle, POSES.idle, 0);
      const calm = 1 - s;
      // покачивание бёдрами и «волна» телом в такт — поверх любой позы
      const sway = Math.sin(ph), wave = (o) => Math.sin(ph * 2 - o);
      p.hips = [p.hips[0] + wave(0) * 0.12 * calm, p.hips[1] + sway * 0.35 * calm, p.hips[2] + sway * 0.22 * calm];
      p.spine = [p.spine[0] - wave(0.8) * 0.14, p.spine[1] - sway * 0.2 * calm, p.spine[2] - sway * 0.16 * calm];
      p.chest = [p.chest[0] - wave(1.6) * 0.12, p.chest[1], p.chest[2] - sway * 0.1 * calm];
      p.neck = [p.neck[0] + wave(2.4) * 0.12, p.neck[1], p.neck[2]];
      p.head = [p.head[0], p.head[1] + Math.sin(ph * 0.5) * 0.3 * calm, p.head[2] + sway * 0.15];
      p.shL = [p.shL[0], p.shL[1], p.shL[2] + Math.sin(ph * 0.5) * 0.5 * calm]; // свободная рука гладит себя
      p.thL = [p.thL[0] - Math.max(0, sway) * 0.3 * calm, p.thL[1], p.thL[2]];
      p.knL = [p.knL[0] + Math.max(0, sway) * 0.5 * calm, p.knL[1], p.knL[2]];
      if (move && move.twerk) p.hips = [p.hips[0] + Math.sin(move.t * 50) * 0.18 * s, p.hips[1], p.hips[2]];
      applyPose(doe, p);
      doe.J.hips.position.x = sway * 0.07 * calm;
      doe.root.position.y = p.lift;
      doe.root.rotation.z = p.flip;
      doe.root.rotation.x = p.lean;
      doe.root.rotation.y = -0.35 + Math.sin(ph * 0.5) * 0.2 * calm;
      doe.nose.material.emissiveIntensity = 1 + Math.sin(time * 10) * 0.6;
      // гирлянда-купальник мигает в такт
      const bstep = Math.floor(beat * 2);
      doe.bulbs.forEach((b, i) => b.material.color.setHex((bstep + i) % 3 === 0 ? 0x333333 : b.userData.c));

      // публика: хлопает на сильную долю, на промах тянется вилкой
      for (const c of crowd) {
        const clap = Math.max(0, Math.cos(beat * Math.PI * 2)) ** 6;
        c.greed = Math.max(0, c.greed - dt * 0.8);
        c.flippers[0].rotation.z = -0.2 - clap * 0.9;
        c.flippers[1].rotation.z = 0.2 + clap * 0.9 - c.greed * 0.4;
        c.flippers[1].rotation.x = -c.greed * 1.6;
        c.g.rotation.x = c.greed * 0.35;
        c.g.position.y = Math.abs(Math.sin(ph)) * 0.08;
        for (const e of c.eyes) e.scale.setScalar(1 + c.greed * 0.8 + heat * 0.4);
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

      // световое шоу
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

      // камера смотрит на олениху; на смелых приёмах чуть наезжает
      const zoom = move && move.pose === 'invert' ? 0.6 : 0;
      const dist = (W < H ? 4.9 : 4.6) + zoom - heat * 0.4;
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
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      wrap.remove();
    }

    // для автотестов
    window.__dance = { hit, notes, songTime, get score() { return score; }, total, finish: () => { notes.forEach((n) => (n.done = true)); }, pose: (name) => { lockPose = true; move = { pose: name, t: 30, dur: 99, twerk: name === "drop" }; } };
  });
}
