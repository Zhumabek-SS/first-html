/* Рогатка: общий движок для мини-игр (буквы имени и подарок). */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- Звук (WebAudio, без файлов) ----------
  const Sfx = {
    ctx: null,
    on: true,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.on = false; }
    },
    tone(f1, f2, dur, type = 'sine', vol = 0.15) {
      if (!this.on || !this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    stretch() { this.tone(180, 260, 0.08, 'triangle', 0.05); },
    shoot() { this.tone(600, 180, 0.25, 'triangle', 0.12); },
    hit() { this.tone(880, 1320, 0.12, 'square', 0.07); setTimeout(() => this.tone(1320, 1760, 0.1, 'square', 0.05), 70); },
    thud() { this.tone(160, 60, 0.18, 'sine', 0.12); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, f * 1.01, 0.3, 'triangle', 0.12), i * 120)); },
  };

  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function circleRect(b, cx, cy, hw, hh) {
    const nx = clamp(b.x, cx - hw, cx + hw), ny = clamp(b.y, cy - hh, cy + hh);
    const dx = b.x - nx, dy = b.y - ny;
    return dx * dx + dy * dy <= b.r * b.r;
  }

  // ---------- Движок ----------
  class SlingGame {
    constructor(canvas) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.scene = null;
      this.ball = null;
      this.drag = null;
      this.parts = [];
      this.texts = [];
      this.trail = [];
      this.snow = [];
      this.stars = [];
      this.time = 0;
      this.shots = 0;
      this.running = false;
      this.tick = this.tick.bind(this);
      canvas.addEventListener('pointerdown', (e) => this.down(e));
      canvas.addEventListener('pointermove', (e) => this.move(e));
      canvas.addEventListener('pointerup', (e) => this.up(e));
      canvas.addEventListener('pointercancel', () => (this.drag = null));
      window.addEventListener('resize', () => this.resize());
    }

    setScene(scene) {
      this.scene = scene;
      this.ball = null;
      this.drag = null;
      this.parts = [];
      this.texts = [];
      this.trail = [];
      this.shots = 0;
      this.resize();
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.tick);
    }

    stop() { this.running = false; }

    resize() {
      const r = this.c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width;
      this.h = r.height;
      this.c.width = Math.round(r.width * dpr);
      this.c.height = Math.round(r.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.anchor = { x: this.w / 2, y: this.h - clamp(this.h * 0.17, 110, 150) };
      this.maxPull = clamp(Math.min(this.w, this.h) * 0.27, 80, 130);
      this.g = this.h * 1.35;
      // мощность: при полном натяжении мяч долетает чуть выше верха экрана
      this.power = Math.sqrt(2 * this.g * this.anchor.y * 1.05) / this.maxPull;
      this.ballR = clamp(this.w * 0.028, 9, 13);
      if (this.snow.length === 0) {
        for (let i = 0; i < 70; i++) this.snow.push({ x: Math.random(), y: Math.random(), s: rand(0.6, 2.4), v: rand(0.02, 0.06), p: rand(0, TAU) });
        for (let i = 0; i < 40; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.6, s: rand(0.5, 1.6), p: rand(0, TAU) });
      }
      if (this.scene && this.scene.layout) this.scene.layout(this);
    }

    pos(e) {
      const r = this.c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    down(e) {
      Sfx.init();
      if (this.ball || !this.scene || this.scene.locked) return;
      const p = this.pos(e);
      const near = Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) < 110;
      if (!near && p.y < this.h * 0.55) return;
      this.drag = { sx: p.x, sy: p.y, px: 0, py: 0, lastStep: 0 };
      try { this.c.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    }

    move(e) {
      if (!this.drag) return;
      const p = this.pos(e);
      // натяжение = смещение пальца от точки касания (удобно на маленьком экране)
      let dx = p.x - this.drag.sx, dy = p.y - this.drag.sy;
      const len = Math.hypot(dx, dy);
      if (len > this.maxPull) { dx *= this.maxPull / len; dy *= this.maxPull / len; }
      this.drag.px = dx;
      this.drag.py = dy;
      const step = Math.floor(Math.min(len, this.maxPull) / 25);
      if (step !== this.drag.lastStep) { this.drag.lastStep = step; Sfx.stretch(); }
      e.preventDefault();
    }

    up() {
      if (!this.drag) return;
      const d = this.drag;
      this.drag = null;
      if (Math.hypot(d.px, d.py) < 14) return;
      this.ball = {
        x: this.anchor.x + d.px,
        y: this.anchor.y + d.py,
        vx: -d.px * this.power,
        vy: -d.py * this.power,
        r: this.ballR,
        life: 0,
      };
      this.trail = [];
      this.shots++;
      Sfx.shoot();
      buzz(10);
    }

    previewPoints(px, py) {
      const pts = [];
      let x = this.anchor.x + px, y = this.anchor.y + py;
      let vx = -px * this.power, vy = -py * this.power;
      const dt = 1 / 60;
      for (let i = 0; i < 34; i++) {
        for (let k = 0; k < 2; k++) {
          vy += this.g * dt; x += vx * dt; y += vy * dt;
          if (x < this.ballR) { x = this.ballR; vx = -vx * 0.7; }
          if (x > this.w - this.ballR) { x = this.w - this.ballR; vx = -vx * 0.7; }
        }
        pts.push({ x, y });
      }
      return pts;
    }

    burst(x, y, colors, n = 18, speed = 260) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), v = rand(speed * 0.3, speed);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: rand(0.5, 1), max: 1, color: colors[i % colors.length], size: rand(2, 5), rot: rand(0, TAU), vr: rand(-8, 8), conf: false });
      }
    }

    confetti(n = 140) {
      const cols = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#ffffff'];
      for (let i = 0; i < n; i++) {
        this.parts.push({ x: rand(0, this.w), y: rand(-this.h * 0.4, -10), vx: rand(-40, 40), vy: rand(80, 260), life: rand(2.5, 4.5), max: 4.5, color: cols[i % cols.length], size: rand(5, 9), rot: rand(0, TAU), vr: rand(-6, 6), conf: true });
      }
    }

    floatText(x, y, text, color = '#fff') {
      this.texts.push({ x, y, text, color, life: 1 });
    }

    tick(now) {
      if (!this.running) return;
      const dt = Math.min(0.033, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      requestAnimationFrame(this.tick);
    }

    update(dt) {
      this.time += dt;
      if (this.scene) this.scene.update(dt, this);
      const b = this.ball;
      if (b) {
        // мелкие подшаги, чтобы быстрый мяч не проскакивал сквозь блоки
        const steps = 3;
        const h = dt / steps;
        for (let s = 0; s < steps && this.ball; s++) {
          b.vy += this.g * h;
          b.x += b.vx * h;
          b.y += b.vy * h;
          if (b.x < b.r) { b.x = b.r; b.vx = -b.vx * 0.7; Sfx.thud(); }
          if (b.x > this.w - b.r) { b.x = this.w - b.r; b.vx = -b.vx * 0.7; Sfx.thud(); }
          if (this.scene && this.scene.hit(b, this)) {
            Sfx.hit();
            buzz(25);
            this.ball = null;
          }
        }
        if (this.ball) {
          b.life += dt;
          this.trail.push({ x: b.x, y: b.y });
          if (this.trail.length > 14) this.trail.shift();
          if (b.y > this.h + 40 || b.life > 6) {
            this.burst(clamp(b.x, 10, this.w - 10), this.h - 20, ['#ffffff', '#cfe8ff'], 10, 160);
            this.ball = null;
          }
        }
      }
      if (!this.ball && this.trail.length) this.trail.shift();
      for (const p of this.parts) {
        p.life -= dt;
        if (p.conf) {
          p.vx += Math.sin(this.time * 3 + p.rot) * 30 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
        } else {
          p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        }
        p.rot += p.vr * dt;
      }
      this.parts = this.parts.filter((p) => p.life > 0 && p.y < this.h + 30);
      for (const t of this.texts) { t.life -= dt * 0.9; t.y -= 50 * dt; }
      this.texts = this.texts.filter((t) => t.life > 0);
      for (const s of this.snow) {
        s.y += s.v * dt; s.x += Math.sin(this.time + s.p) * 0.01 * dt;
        if (s.y > 1) { s.y = -0.02; s.x = Math.random(); }
      }
    }

    drawBg(ctx) {
      const { w, h } = this;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1033');
      g.addColorStop(0.6, '#1b2a6b');
      g.addColorStop(1, '#2c4a8a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (const s of this.stars) {
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(this.time * 2 + s.p);
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x * w, s.y * h, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      // луна
      ctx.fillStyle = 'rgba(255,248,220,0.9)';
      const mx = w * 0.84, my = this.anchor.y - 70;
      ctx.beginPath(); ctx.arc(mx, my, 18, 0, TAU); ctx.fill();
      ctx.fillStyle = '#213275';
      ctx.beginPath(); ctx.arc(mx - 8, my - 4, 16, 0, TAU); ctx.fill();
      // снежные холмы
      const gy = this.anchor.y + 40;
      ctx.fillStyle = '#dfeeff';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, gy + 10);
      ctx.quadraticCurveTo(w * 0.25, gy - 25, w * 0.5, gy + 5);
      ctx.quadraticCurveTo(w * 0.78, gy + 30, w, gy - 10);
      ctx.lineTo(w, h);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, gy + 35);
      ctx.quadraticCurveTo(w * 0.4, gy + 15, w, gy + 40);
      ctx.lineTo(w, h);
      ctx.fill();
      // ёлочки
      this.tree(ctx, w * 0.1, gy + 18, 34);
      this.tree(ctx, w * 0.9, gy + 8, 44);
      this.tree(ctx, w * 0.8, gy + 22, 26);
    }

    tree(ctx, x, y, s) {
      ctx.fillStyle = '#5b3a1e';
      ctx.fillRect(x - s * 0.08, y - s * 0.2, s * 0.16, s * 0.25);
      ctx.fillStyle = '#1f7a4d';
      for (let i = 0; i < 3; i++) {
        const ty = y - s * 0.2 - i * s * 0.3;
        const tw = s * (0.55 - i * 0.12);
        ctx.beginPath(); ctx.moveTo(x - tw, ty); ctx.lineTo(x + tw, ty); ctx.lineTo(x, ty - s * 0.5); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.arc(x, y - s * 1.12, s * 0.06, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    drawSnowball(ctx, x, y, r) {
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#a9c7ea');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }

    draw() {
      const ctx = this.ctx, a = this.anchor;
      if (!a) return;
      this.drawBg(ctx);
      if (this.scene) this.scene.draw(ctx, this);

      // траектория-подсказка
      if (this.drag && Math.hypot(this.drag.px, this.drag.py) > 14) {
        const pts = this.previewPoints(this.drag.px, this.drag.py);
        pts.forEach((p, i) => {
          ctx.globalAlpha = 0.85 * (1 - i / pts.length);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
        });
        ctx.globalAlpha = 1;
      }

      // рогатка
      const lx = a.x - 24, rx = a.x + 24, ty = a.y - 4;
      const bx = this.drag ? a.x + this.drag.px : a.x;
      const by = this.drag ? a.y + this.drag.py : a.y;
      const loaded = !this.ball;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#5b3412';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(a.x, a.y + 85); ctx.lineTo(a.x, a.y + 30); ctx.stroke();
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(a.x, a.y + 32); ctx.quadraticCurveTo(lx, a.y + 28, lx, ty); ctx.stroke();
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = 5;
      if (loaded) {
        ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(bx, by); ctx.lineTo(rx, ty); ctx.stroke();
        this.drawSnowball(ctx, bx, by, this.ballR);
      } else {
        ctx.beginPath(); ctx.moveTo(lx, ty); ctx.quadraticCurveTo(a.x, ty + 10, rx, ty); ctx.stroke();
      }
      ctx.strokeStyle = '#7a4a1e';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(a.x, a.y + 32); ctx.quadraticCurveTo(rx, a.y + 28, rx, ty); ctx.stroke();

      // летящий снежок
      this.trail.forEach((p, i) => {
        ctx.globalAlpha = (i / this.trail.length) * 0.35;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, this.ballR * (0.4 + 0.6 * i / this.trail.length), 0, TAU); ctx.fill();
      });
      ctx.globalAlpha = 1;
      if (this.ball) this.drawSnowball(ctx, this.ball.x, this.ball.y, this.ball.r);

      // частицы
      for (const p of this.parts) {
        ctx.globalAlpha = clamp(p.life / (p.conf ? 1 : p.max), 0, 1);
        ctx.fillStyle = p.color;
        if (p.conf) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (const t of this.texts) {
        ctx.globalAlpha = clamp(t.life, 0, 1);
        ctx.fillStyle = t.color;
        ctx.font = '800 26px -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;

      // снегопад поверх всего
      ctx.fillStyle = '#ffffff';
      for (const s of this.snow) {
        ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.arc(s.x * this.w, s.y * this.h, s.s, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (this.scene && this.scene.drawHint && !this.ball && !this.drag) this.scene.drawHint(ctx, this);
    }
  }

  function drawPullHint(ctx, g, text) {
    const a = g.anchor;
    const k = (Math.sin(g.time * 3) + 1) / 2;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, a.x, a.y + 112);
    ctx.globalAlpha = 0.5 + 0.3 * k;
    ctx.beginPath(); ctx.arc(a.x, a.y + 30 + k * 30, 14, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---------- Сцена 1: буквы ----------
  const COLORS = ['#e63946', '#2a9d8f', '#e9c46a', '#4361ee', '#9b5de5', '#f3722c'];

  class LetterScene {
    constructor(letters, onLetter) {
      this.onLetter = onLetter;
      this.top = 140;
      this.rows = [];
      this.setLetters(letters);
    }

    setLetters(letters) {
      this.letters = letters;
      const n = 4;
      const per = Math.ceil(letters.length / n);
      this.rows = [];
      for (let r = 0; r < n; r++) {
        const chunk = letters.slice(r * per, (r + 1) * per);
        this.rows.push({
          blocks: chunk.map((ch, i) => ({ ch, color: COLORS[(r * 2 + i) % COLORS.length], hidden: 0, pop: 1 })),
          offset: Math.random() * 200,
          speed: [26, -34, 30, -22][r],
        });
      }
      if (this.g) this.layout(this.g);
    }

    layout(g) {
      this.g = g;
      const top = this.top + 8;
      const bottom = g.anchor.y - clamp(g.h * 0.2, 120, 190);
      const avail = Math.max(120, bottom - top);
      this.s = clamp(Math.min(g.w / 8.4, avail / 5.2), 30, 54);
      this.spacing = this.s * 1.2;
      const gap = (avail - this.s) / (this.rows.length - 1);
      this.rows.forEach((row, i) => {
        row.y = top + this.s / 2 + i * gap;
        row.len = Math.max(g.w + this.spacing, row.blocks.length * this.spacing);
      });
      this.speedK = clamp(g.w / 400, 0.8, 1.6);
    }

    each(fn) {
      for (const row of this.rows) {
        row.blocks.forEach((b, i) => {
          const x = (((i * this.spacing + row.offset) % row.len) + row.len) % row.len - this.spacing / 2;
          fn(b, x, row.y, row);
        });
      }
    }

    update(dt) {
      for (const row of this.rows) {
        row.offset += row.speed * this.speedK * dt;
        for (const b of row.blocks) {
          if (b.hidden > 0) { b.hidden -= dt; if (b.hidden <= 0) b.pop = 0; }
          else if (b.pop < 1) b.pop = Math.min(1, b.pop + dt * 4);
        }
      }
    }

    hit(ball, g) {
      let res = false;
      const hs = this.s / 2;
      this.each((b, x, y) => {
        if (res || b.hidden > 0) return;
        if (circleRect(ball, x, y, hs, hs)) {
          res = true;
          b.hidden = 0.9;
          g.burst(x, y, [b.color, '#ffffff', '#ffd166'], 20, 280);
          g.floatText(x, y - this.s * 0.6, b.ch, '#ffd166');
          this.onLetter(b.ch);
        }
      });
      return res;
    }

    draw(ctx) {
      const s = this.s;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const row of this.rows) {
        // ледяная полка
        ctx.fillStyle = 'rgba(190,225,255,0.18)';
        roundRect(ctx, 4, row.y + s / 2 + 3, this.g.w - 8, 6, 3);
        ctx.fill();
      }
      this.each((b, x, y) => {
        if (b.hidden > 0 || x < -s || x > this.g.w + s) return;
        const k = b.pop < 1 ? 1 - Math.pow(1 - b.pop, 3) : 1;
        const sz = s * k;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        roundRect(ctx, -sz / 2 + 2, -sz / 2 + 4, sz, sz, sz * 0.2); ctx.fill();
        ctx.fillStyle = b.color;
        roundRect(ctx, -sz / 2, -sz / 2, sz, sz, sz * 0.2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        roundRect(ctx, -sz / 2 + 3, -sz / 2 + 3, sz - 6, sz * 0.32, sz * 0.15); ctx.fill();
        // шапка снега
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(-sz * 0.12, -sz / 2 + 1, sz * 0.32, sz * 0.09, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(sz * 0.56)}px -apple-system, "Segoe UI", Roboto, sans-serif`;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 3;
        ctx.fillText(b.ch, 0, sz * 0.04);
        ctx.restore();
      });
    }

    drawHint(ctx, g) { if (!g.shots) drawPullHint(ctx, g, 'Потяни снежок вниз и отпусти'); }
  }

  // ---------- Сцена 2: подарок ----------
  class GiftScene {
    constructor(onWin) {
      this.onWin = onWin;
      this.need = 3;
      this.hits = 0;
      this.t = Math.random() * 10;
      this.shake = 0;
      this.done = false;
      this.top = 120;
    }

    layout(g) {
      this.g = g;
      const top = this.top + 20;
      const bottom = g.anchor.y - clamp(g.h * 0.22, 130, 200);
      this.cx = g.w / 2;
      this.cy = (top + bottom) / 2;
      this.ax = g.w * 0.3;
      this.ay = Math.max(20, (bottom - top) * 0.3);
      this.size = clamp(g.w * 0.19, 60, 96);
      this.pos();
    }

    pos() {
      this.x = this.cx + this.ax * Math.sin(this.t * 1.0);
      this.y = this.cy + this.ay * Math.sin(this.t * 1.6 + 0.7);
    }

    update(dt) {
      if (!this.done) this.t += dt * (0.9 + this.hits * 0.35);
      this.pos();
      this.shake = Math.max(0, this.shake - dt * 2);
    }

    hit(ball, g) {
      if (this.done) return false;
      const hs = this.size / 2;
      if (!circleRect(ball, this.x, this.y, hs, hs)) return false;
      this.hits++;
      this.shake = 0.6;
      g.burst(this.x, this.y, ['#ffd166', '#ffffff', '#e63946'], 26, 300);
      if (this.hits >= this.need) {
        this.done = true;
        this.locked = true;
        g.burst(this.x, this.y, ['#ffd166', '#ff4d6d', '#06d6a0', '#4cc9f0', '#ffffff'], 80, 520);
        g.confetti();
        Sfx.win();
        buzz([40, 60, 40]);
        setTimeout(() => this.onWin(), 1100);
      } else {
        g.floatText(this.x, this.y - this.size * 0.8, `Ещё ${this.need - this.hits}!`, '#ffd166');
      }
      return true;
    }

    draw(ctx, g) {
      // индикатор попаданий
      for (let i = 0; i < this.need; i++) {
        const x = g.w / 2 + (i - (this.need - 1) / 2) * 34, y = this.top + 4;
        ctx.font = '26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = i < this.hits ? 1 : 0.3;
        ctx.fillText('⭐', x, y);
      }
      ctx.globalAlpha = 1;
      if (this.done) return;
      const s = this.size;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(Math.sin(g.time * 40) * this.shake * 0.25);
      // тень/свечение
      ctx.shadowColor = 'rgba(255,209,102,0.7)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#d62839';
      roundRect(ctx, -s / 2, -s * 0.32, s, s * 0.82, 8); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ef233c';
      roundRect(ctx, -s * 0.56, -s * 0.5, s * 1.12, s * 0.24, 6); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-s * 0.08, -s * 0.5, s * 0.16, s);
      ctx.fillRect(-s / 2, s * 0.02, s, s * 0.12);
      // бант
      ctx.beginPath(); ctx.ellipse(-s * 0.17, -s * 0.58, s * 0.18, s * 0.11, -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.17, -s * 0.58, s * 0.18, s * 0.11, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4a261';
      ctx.beginPath(); ctx.arc(0, -s * 0.55, s * 0.08, 0, TAU); ctx.fill();
      // трещины после попаданий
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      if (this.hits >= 1) { ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.2); ctx.lineTo(-s * 0.25, 0); ctx.lineTo(-s * 0.35, s * 0.25); ctx.stroke(); }
      if (this.hits >= 2) { ctx.beginPath(); ctx.moveTo(s * 0.4, -s * 0.25); ctx.lineTo(s * 0.22, -s * 0.05); ctx.lineTo(s * 0.36, s * 0.3); ctx.stroke(); }
      ctx.restore();
    }

    drawHint(ctx, g) { if (this.hits === 0 && !this.done) drawPullHint(ctx, g, 'Попади в подарок 3 раза!'); }
  }

  window.SantaGame = { SlingGame, LetterScene, GiftScene, Sfx };
})();
