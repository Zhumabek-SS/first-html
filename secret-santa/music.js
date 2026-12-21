// Новогодняя музыка на WebAudio: без файлов, синтез в браузере.
// Мелодии — общественное достояние: Jingle Bells (1857), «Щедрик» / Carol of the Bells (1916).
// Танцевальный трек — свой. Если положить audio/dance.mp3, мини-игра с шестом возьмёт его.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(n) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * Math.pow(2, (semi - 69) / 12);
}

// "E5:1 G5:0.5 -:1" → [{beat, dur, f}]
function seq(str, start = 0) {
  const out = [];
  let b = start;
  for (const tok of str.trim().split(/\s+/)) {
    const [n, d] = tok.split(':');
    const dur = Number(d);
    if (n !== '-') out.push({ beat: b, dur, f: freq(n), note: n });
    b += dur;
  }
  return out;
}

function buildTracks() {
  const T = {};

  // ---------- Jingle Bells (главная страница) ----------
  {
    const ev = [];
    const half1 = 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:0.5 E5:4 F5:1 F5:1 F5:1.5 F5:0.5 F5:1 E5:1 E5:1 E5:0.5 E5:0.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2';
    const half2 = 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:0.5 E5:4 F5:1 F5:1 F5:1.5 F5:0.5 F5:1 E5:1 E5:1 E5:0.5 E5:0.5 G5:1 G5:1 F5:1 D5:1 C5:4';
    seq(half1, 0).concat(seq(half2, 32)).forEach((e) => ev.push({ ...e, i: 'bell', v: 0.22 }));
    const roots = ['C', 'C', 'C', 'C', 'F', 'C', 'D', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C'];
    const fifth = { C: 'G2', F: 'C3', D: 'A2', G: 'D3' };
    roots.forEach((r, bar) => {
      ev.push({ beat: bar * 4, dur: 1.5, f: freq(r + '2'), i: 'bass', v: 0.3 });
      ev.push({ beat: bar * 4 + 2, dur: 1.5, f: freq(fifth[r]), i: 'bass', v: 0.25 });
      for (let k = 0; k < 4; k++) ev.push({ beat: bar * 4 + k, i: k % 2 ? 'snare' : 'kick', v: k % 2 ? 0.08 : 0.25 });
      for (let k = 0; k < 8; k++) ev.push({ beat: bar * 4 + k * 0.5, i: 'sleigh', v: k % 2 ? 0.05 : 0.08 });
    });
    T.jingle = { bpm: 160, len: 64, ev };
  }

  // ---------- «Щедрик» — напряжённая битва (3/4) ----------
  {
    const ev = [];
    const bass = ['G2', 'G2', 'F2', 'F2', 'Eb2', 'Eb2', 'D2', 'D2'];
    for (let bar = 0; bar < 16; bar++) {
      const b = bar * 3;
      seq('Bb4:1 A4:0.5 Bb4:0.5 G4:1', b).forEach((e) => ev.push({ ...e, i: 'bell', v: 0.2 }));
      if (bar >= 8) seq('D6:1 C6:0.5 D6:0.5 Bb5:1', b).forEach((e) => ev.push({ ...e, i: 'lead', v: 0.05 }));
      if (bar >= 4 && bar < 8) seq('G5:1 F5:0.5 G5:0.5 D5:1', b).forEach((e) => ev.push({ ...e, i: 'lead', v: 0.04 }));
      ev.push({ beat: b, dur: 2.8, f: freq(bass[bar % 8]), i: 'bass', v: 0.32 });
      for (let k = 0; k < 3; k++) ev.push({ beat: b + k, i: 'kick', v: k === 0 ? 0.3 : 0.18 });
      for (let k = 0; k < 6; k++) ev.push({ beat: b + k * 0.5, i: 'hat', v: 0.04 });
      if (bar >= 8) ev.push({ beat: b + 2, i: 'snare', v: 0.12 });
    }
    T.battle = { bpm: 168, len: 48, ev };
  }

  // ---------- Танец на шесте (свой трек, 4/4) ----------
  {
    const ev = [];
    const prog = [['A2', 'C5', 'E5', 'A5'], ['F2', 'A4', 'C5', 'F5'], ['C3', 'E5', 'G5', 'C6'], ['G2', 'D5', 'G5', 'B5']];
    for (let bar = 0; bar < 8; bar++) {
      const b = bar * 4;
      const [root, n1, n2, n3] = prog[bar % 4];
      const r = freq(root), oct = r * 2, fifth = r * 1.5;
      [[0, r], [0.75, r], [1.5, oct], [2, r], [2.75, fifth], [3.5, oct]].forEach(([o, f]) => ev.push({ beat: b + o, dur: 0.4, f, i: 'bass', v: 0.32 }));
      for (let k = 0; k < 4; k++) ev.push({ beat: b + k, i: 'kick', v: 0.32 });
      ev.push({ beat: b + 1, i: 'clap', v: 0.16 });
      ev.push({ beat: b + 3, i: 'clap', v: 0.16 });
      for (let k = 0; k < 4; k++) ev.push({ beat: b + k + 0.5, i: 'hat', v: 0.06 });
      // мелодия — по ней строятся стрелки
      const riff = bar % 2 === 0
        ? [[0, n2, 0.5], [1, n1, 0.5], [1.5, n2, 0.5], [2.5, n3, 0.5], [3, n2, 0.75]]
        : [[0, n3, 0.5], [0.5, n2, 0.5], [1.5, n1, 0.5], [2, n2, 1], [3.5, n1, 0.5]];
      riff.forEach(([o, n, d]) => ev.push({ beat: b + o, dur: d, f: freq(n), note: n, i: 'lead', v: 0.09, chart: true }));
    }
    T.dance = { bpm: 116, len: 32, ev };
  }

  // ---------- Драма: автоматы (ре минор, струнные + литавры, нарастает) ----------
  {
    const ev = [];
    const chords = [['D3', 'F3', 'A3', 'D2'], ['Bb2', 'D3', 'F3', 'Bb1'], ['G2', 'Bb2', 'D3', 'G1'], ['A2', 'C#3', 'E3', 'A1']];
    chords.forEach((c, i) => {
      const b = i * 4;
      c.slice(0, 3).forEach((n) => ev.push({ beat: b, dur: 4, f: freq(n), i: 'pad', v: 0.07 }));
      ev.push({ beat: b, dur: 4, f: freq(c[3]), i: 'pad', v: 0.09 });
      ev.push({ beat: b, i: 'timp', f: freq(c[3]) * 2, v: 0.5 });
      ev.push({ beat: b + 2, i: 'timp', f: freq(c[3]) * 2, v: 0.3 });
      ev.push({ beat: b + 3, i: 'timp', f: freq(c[3]) * 2, v: 0.22 });
      ev.push({ beat: b + 3.5, i: 'timp', f: freq(c[3]) * 2, v: 0.3 });
    });
    seq('A4:2 Bb4:2 A4:1.5 G4:0.5 F4:4 G4:2 A4:2 E4:4', 0).forEach((e) => ev.push({ ...e, i: 'pad', v: 0.06 }));
    T.drama = { bpm: 84, len: 16, ev };
  }

  // ---------- Реквием: смерть оленя (медленный хор, ре минор) ----------
  {
    const ev = [];
    const chords = [['D3', 'F3', 'A3'], ['Bb2', 'D3', 'F3'], ['G2', 'Bb2', 'D3'], ['A2', 'C#3', 'E3']];
    chords.forEach((c, i) => {
      c.forEach((n) => ev.push({ beat: i * 4, dur: 4.2, f: freq(n), i: 'choir', v: 0.06 }));
      ev.push({ beat: i * 4, dur: 4.2, f: freq(c[0]) / 2, i: 'pad', v: 0.08 });
      ev.push({ beat: i * 4, i: 'timp', f: freq(c[0]), v: 0.35 });
    });
    seq('D5:3 C#5:1 D5:2 F5:2 E5:3 D5:1 C#5:4', 0).forEach((e) => ev.push({ ...e, i: 'choir', v: 0.05 }));
    T.requiem = { bpm: 56, len: 16, ev };
  }

  // ---------- Ангельская: спуск Санты (ре мажор, хор, арфа, колокольчики) ----------
  {
    const ev = [];
    const chords = [['D4', 'F#4', 'A4', 'D3'], ['G3', 'B3', 'D4', 'G2'], ['B3', 'D4', 'F#4', 'B2'], ['A3', 'C#4', 'E4', 'A2']];
    chords.forEach((c, i) => {
      const b = i * 4;
      c.slice(0, 3).forEach((n) => ev.push({ beat: b, dur: 4.3, f: freq(n), i: 'choir', v: 0.055 }));
      ev.push({ beat: b, dur: 4.3, f: freq(c[3]), i: 'pad', v: 0.05 });
      // арфа: арпеджио восьмыми вверх
      const arp = [c[3], c[0], c[1], c[2]].map(freq);
      for (let k = 0; k < 8; k++) ev.push({ beat: b + k * 0.5, dur: 1.5, f: arp[k % 4] * (k >= 4 ? 2 : 1), i: 'harp', v: 0.09 });
      ev.push({ beat: b + 0.01, dur: 1, f: freq(c[2]) * 4, i: 'bell', v: 0.05 });
    });
    seq('A5:2 F#5:1 G5:1 A5:2 D6:2 B5:3 A5:1 E5:4', 0).forEach((e) => ev.push({ ...e, i: 'choir', v: 0.045 }));
    T.angel = { bpm: 66, len: 16, ev };
  }
  return T;
}

export class Music {
  constructor() {
    this.ctx = null;
    this.enabled = localStorage.getItem('ss_music') !== '0';
    this.tracks = buildTracks();
    this.cur = null;
    this.rate = 1;
    this.timer = null;
    this.src = null;
    if (typeof window !== 'undefined') this.installUnlock();
  }

  // ---------- iPhone / Telegram: разблокировка звука ----------
  // iOS включает звук только по «настоящему» касанию (touchend/click), а беззвучный режим
  // глушит WebAudio. Лечим: на каждом касании будим AudioContext, играем тишину,
  // и держим тихий <audio> в цикле — тогда iOS считает страницу медиаплеером и звук идёт
  // даже при включённом беззвучном режиме.
  installUnlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const handler = () => this.unlock();
    for (const ev of ['touchend', 'click', 'keydown', 'pointerup']) window.addEventListener(ev, handler, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) { this.ctx.suspend(); if (this.tag) this.tag.pause(); }
      else this.unlock();
    });
  }

  silentTag() {
    if (this.tag) return this.tag;
    // 1 секунда тишины: WAV 8 кГц, 8 бит
    const n = 8000, b = new ArrayBuffer(44 + n), v = new DataView(b);
    const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    const a = document.createElement('audio');
    a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    a.loop = true;
    a.setAttribute('playsinline', '');
    a.setAttribute('webkit-playsinline', '');
    a.preload = 'auto';
    a.volume = 0.01;
    this.tag = a;
    return a;
  }

  unlock() {
    const ctx = this.init();
    if (!ctx) return;
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
    if (!this.unlocked) {
      // короткий пустой звук прямо в обработчике касания — так iOS «открывает» звук
      try {
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch (e) {}
    }
    if (this.enabled && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) {
      const t = this.silentTag();
      if (t.paused) t.play().catch(() => {});
    }
  }

  init() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { return null; }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.6 : 0;
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') { try { this.ctx.resume(); } catch (e) {} }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = on;
    localStorage.setItem('ss_music', on ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05);
    if (!on && this.tag) this.tag.pause();
    if (on) this.unlock();
  }

  // ---------- инструменты ----------
  voice(e, t, spb) {
    const c = this.ctx, out = this.master;
    const dur = (e.dur || 0.25) * spb;
    const g = c.createGain();
    g.connect(out);
    const v = e.v || 0.1;
    if (e.i === 'bell') {
      for (const [mul, vol] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
        const o = c.createOscillator(), gg = c.createGain();
        o.type = 'sine';
        o.frequency.value = e.f * mul;
        gg.gain.setValueAtTime(v * vol, t);
        gg.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.4, dur * 1.6));
        o.connect(gg).connect(out);
        o.start(t);
        o.stop(t + Math.max(0.4, dur * 1.6) + 0.05);
      }
      return;
    }
    if (e.i === 'pad' || e.i === 'choir') {
      // струнные: расстроенные пилы через фильтр; хор: «а-а» — треугольники с вибрато через полосовой фильтр
      const choir = e.i === 'choir';
      const f = c.createBiquadFilter();
      f.type = choir ? 'bandpass' : 'lowpass';
      f.frequency.value = choir ? 900 : 1400;
      f.Q.value = choir ? 0.8 : 0.5;
      f.connect(g);
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = choir ? 5 : 4.5;
      lg.gain.value = e.f * 0.006;
      lfo.connect(lg);
      for (const det of [-7, 0, 7]) {
        const o = c.createOscillator();
        o.type = choir ? 'triangle' : 'sawtooth';
        o.frequency.value = e.f;
        o.detune.value = det;
        lg.connect(o.frequency);
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 1.3);
      }
      lfo.start(t);
      lfo.stop(t + dur + 1.3);
      const att = Math.min(0.8, dur * 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + att);
      g.gain.setValueAtTime(v, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
      return;
    }
    if (e.i === 'harp') {
      const o = c.createOscillator(), o2 = c.createOscillator();
      o.type = 'triangle'; o2.type = 'sine';
      o.frequency.value = e.f; o2.frequency.value = e.f * 2;
      o.connect(g); o2.connect(g);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.start(t); o2.start(t);
      o.stop(t + 1.7); o2.stop(t + 1.7);
      return;
    }
    if (e.i === 'timp') {
      // литавра: низкий удар с опусканием тона + шум
      const o = c.createOscillator();
      o.frequency.setValueAtTime(e.f * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(e.f, t + 0.08);
      o.connect(g);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.start(t);
      o.stop(t + 1.5);
      const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
      n.buffer = this.noise;
      nf.type = 'lowpass'; nf.frequency.value = 400;
      ng.gain.setValueAtTime(v * 0.6, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      n.connect(nf).connect(ng).connect(out);
      n.start(t); n.stop(t + 0.3);
      return;
    }
    if (e.i === 'lead' || e.i === 'bass') {
      const o = c.createOscillator();
      o.type = e.i === 'lead' ? 'square' : 'triangle';
      o.frequency.value = e.f;
      let node = o;
      if (e.i === 'bass') {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 600;
        o.connect(lp);
        node = lp;
      }
      node.connect(g);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.01);
      g.gain.setValueAtTime(v, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t);
      o.stop(t + dur + 0.05);
      return;
    }
    if (e.i === 'kick') {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(v * 2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.2);
      return;
    }
    // шумовые: hat / snare / clap / sleigh
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const f = c.createBiquadFilter();
    const len = { hat: 0.05, snare: 0.15, clap: 0.12, sleigh: 0.08 }[e.i] || 0.05;
    f.type = e.i === 'snare' || e.i === 'clap' ? 'bandpass' : 'highpass';
    f.frequency.value = { hat: 8000, snare: 1800, clap: 1200, sleigh: 9000 }[e.i] || 6000;
    n.connect(f).connect(g);
    g.gain.setValueAtTime(v * 2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.start(t, Math.random() * 0.5);
    n.stop(t + len + 0.02);
    if (e.i === 'sleigh') {
      const o = c.createOscillator(), gg = c.createGain();
      o.frequency.value = 2600 + Math.random() * 400;
      gg.gain.setValueAtTime(v * 0.3, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(gg).connect(out);
      o.start(t);
      o.stop(t + 0.08);
    }
  }

  // ---------- проигрывание ----------
  play(name, { at, loop = true, rate } = {}) {
    if (!this.init()) return 0;
    if (this.cur && this.cur.name === name && at === undefined) return this.cur.t0;
    this.stop();
    const tr = this.tracks[name];
    const steps = new Map();
    for (const e of tr.ev) {
      const k = Math.round(e.beat * 4);
      if (!steps.has(k)) steps.set(k, []);
      steps.get(k).push(e);
    }
    if (rate) this.rate = rate;
    const t0 = at !== undefined ? at : this.ctx.currentTime + 0.08;
    this.cur = { name, tr, steps, step: 0, next: t0, t0, loop };
    const tick = () => {
      const cur = this.cur;
      if (!cur) return;
      while (cur.next < this.ctx.currentTime + 0.25) {
        const total = cur.tr.len * 4;
        if (!cur.loop && cur.step >= total) { this.stopTimer(); return; }
        const k = cur.step % total;
        const spb = 60 / (cur.tr.bpm * this.rate);
        const evs = cur.steps.get(k);
        if (evs) for (const e of evs) this.voice(e, cur.next, spb);
        cur.step++;
        cur.next += spb / 4;
      }
    };
    tick();
    this.timer = setInterval(tick, 30);
    return t0;
  }

  setRate(r) { this.rate = r; }

  stopTimer() { clearInterval(this.timer); this.timer = null; }

  stop() {
    this.stopTimer();
    this.cur = null;
    if (this.src) { try { this.src.stop(); } catch (e) {} this.src = null; }
  }

  // Время (в секундах от начала) нот мелодии танцевального трека — для стрелок.
  danceChart(loops = 2) {
    const tr = this.tracks.dance;
    const spb = 60 / tr.bpm;
    const out = [];
    for (let l = 0; l < loops; l++) {
      for (const e of tr.ev) if (e.chart) out.push({ t: (e.beat + l * tr.len) * spb, note: e.note });
    }
    return { notes: out.sort((a, b) => a.t - b.t), duration: loops * tr.len * spb };
  }

  // Своя песня: audio/dance.mp3 (если есть)
  async loadBuffer(url) {
    if (!this.init()) return null;
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      const ab = await r.arrayBuffer();
      return await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
    } catch (e) { return null; }
  }

  playBuffer(buf, at, offset = 0, duration) {
    this.stop();
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.connect(this.master);
    s.start(at, offset, duration);
    this.src = s;
  }

  // киношный «БУМ»: глубокий удар + гул (через канал эффектов)
  boom(vol = 0.6, delay = 0) {
    if (!this.init()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 1.8);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g).connect(this.sfx);
    o.start(t); o.stop(t + 2.3);
    this.bang(0.6, vol * 0.5, 180, delay);
  }

  // шумовой хлопок (выстрелы и т.п.)
  bang(dur = 0.07, vol = 0.25, f = 1400, delay = 0) {
    if (!this.init()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(this.sfx);
    n.start(t, Math.random() * 0.5);
    n.stop(t + dur + 0.02);
  }

  // ---------- эффекты (через отдельный канал, звучат даже при выключенной музыке) ----------
  fx(f1, f2, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (!this.init()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

export const music = new Music();
