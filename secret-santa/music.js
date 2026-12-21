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
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = on;
    localStorage.setItem('ss_music', on ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05);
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
