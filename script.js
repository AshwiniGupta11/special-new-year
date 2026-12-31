(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let typeFast = false;

  /* ---------------- time ---------------- */
  const params = new URLSearchParams(location.search);
  const realMidnight = new Date(2027, 0, 1, 0, 0, 0).getTime();
  let midnight = realMidnight;
  if (params.get('t') === 'after') midnight = Date.now() - 1000;
  if (params.get('t') === 'soon') midnight = Date.now() + 90 * 1000;
  const msLeft = () => midnight - Date.now();
  const isNewYear = () => msLeft() <= 0;

  const fmt = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${p(m)}:${p(sec)}`:`${p(m)}:${p(sec)}`;
  };

  /* ---------------- sound ---------------- */
  const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const Sound = {
    ctx: null,
    chords: [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 62]],
    penta: [72, 74, 76, 79, 81, 84, 86, 88],
    idx: 0,
    timer: null,

    init() {
      if (this.ctx) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(c.destination);

      const reverb = c.createConvolver();
      reverb.buffer = this.impulse(3.4);
      const wet = c.createGain();
      wet.gain.value = 0.5;
      reverb.connect(wet).connect(this.master);
      const dry = c.createGain();
      dry.gain.value = 0.65;
      dry.connect(this.master);

      this.bus = c.createGain();
      this.bus.connect(dry);
      this.bus.connect(reverb);

      this.ambient = c.createGain();
      this.ambient.gain.value = 0;
      this.ambient.connect(this.bus);

      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
      if (c.state !== 'running') c.resume();
    },

    impulse(sec) {
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * sec);
      const buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
      return buf;
    },

    ramp(param, v, s) {
      const t = this.ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(v, t + s);
    },

    startAmbient() {
      if (!this.ctx) return;
      this.ramp(this.ambient.gain, 1, 3);
      if (!this.timer) this.loop();
    },
    duckAmbient(s = 2) { if (this.ctx) this.ramp(this.ambient.gain, 0, s); },

    loop() {
      const c = this.ctx;
      const t = c.currentTime + 0.05;
      const chord = this.chords[this.idx++ % this.chords.length];
      chord.forEach((n) => this.pad(n, t, 7.6));
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        const n = this.penta[Math.floor(Math.random() * 6)];
        this.bell(n, t + 0.8 + Math.random() * 4.6, 0.045, this.ambient);
      }
      this.timer = setTimeout(() => this.loop(), 6000);
    },

    pad(n, t, dur) {
      const c = this.ctx;
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.value = mtof(n);
      o2.frequency.value = mtof(n) * 1.004;
      f.type = 'lowpass';
      f.frequency.value = 1000;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.03, t + 2.4);
      g.gain.linearRampToValueAtTime(0.022, t + dur - 2.6);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o1.connect(f);
      o2.connect(f);
      f.connect(g).connect(this.ambient);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    },

    bell(n, t, vol = 0.1, dest) {
      const c = this.ctx;
      [[1, 1], [2.0, 0.3], [3.01, 0.1]].forEach(([m, a]) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = mtof(n) * m;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * a, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 / m + 0.3);
        o.connect(g).connect(dest || this.bus);
        o.start(t);
        o.stop(t + 3);
      });
    },

    chime() {
      if (!this.ctx) return;
      const n = this.penta[Math.floor(Math.random() * this.penta.length)];
      this.bell(n, this.ctx.currentTime + 0.01, 0.07);
    },

    sparkle(up = true) {
      if (!this.ctx) return;
      const notes = up ? [72, 76, 79, 84, 88] : [88, 84, 79, 76, 72];
      notes.forEach((n, i) => this.bell(n, this.ctx.currentTime + 0.02 + i * 0.11, 0.07));
    },

    pop() {
      if (!this.ctx) return;
      const c = this.ctx;
      const t = c.currentTime + 0.01;
      const len = Math.floor(c.sampleRate * 0.6);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      const s = c.createBufferSource();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      s.buffer = buf;
      f.type = 'lowpass';
      f.frequency.value = 700 + Math.random() * 600;
      g.gain.value = 0.18;
      s.connect(f).connect(g).connect(this.bus);
      s.start(t);
      this.bell(this.penta[2 + Math.floor(Math.random() * 6)], t + 0.05, 0.035);
    },
  };


  /* ---------------- our song ---------------- */
  const song = $('#song');
  let songGain = null;
  let songFading = false;

  function routeSong() {
    if (songGain || !Sound.ctx) return;
    try {
      const src = Sound.ctx.createMediaElementSource(song);
      songGain = Sound.ctx.createGain();
      songGain.gain.value = 0;
      src.connect(songGain).connect(Sound.ctx.destination);
    } catch (e) { songGain = null; }
  }

  function playSong() {
    routeSong();
    songFading = false;
    try { song.currentTime = 0; } catch (e) {}
    const p = song.play();
    if (p && p.catch) p.catch(() => {});
    Sound.duckAmbient(2.5);
    if (songGain) {
      songGain.gain.cancelScheduledValues(Sound.ctx.currentTime);
      songGain.gain.setValueAtTime(0, Sound.ctx.currentTime);
      songGain.gain.linearRampToValueAtTime(1, Sound.ctx.currentTime + 2.5);
    }
  }

  song.addEventListener('timeupdate', () => {
    if (!songFading && song.duration && song.duration - song.currentTime < 5) {
      songFading = true;
      if (songGain) Sound.ramp(songGain.gain, 0, 4.5);
      Sound.startAmbient();
    }
  });
  song.addEventListener('ended', () => Sound.startAmbient());

  /* ---------------- sky canvas ---------------- */
  const cvs = $('#sky');
  const ctx = cvs.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  let stars = [];
  let shooting = [];
  let sparks = [];
  let heartPts = [];
  let starAlpha = 1;
  let heartOn = false;

  function sprite(r, g, b) {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const x = s.getContext('2d');
    const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, `rgba(255,255,255,1)`);
    grad.addColorStop(0.18, `rgba(${r},${g},${b},.95)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},.28)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 64);
    return s;
  }
  const SPR = {
    gold: sprite(245, 210, 122),
    rose: sprite(232, 106, 142),
    blush: sprite(246, 182, 200),
    cream: sprite(255, 244, 230),
    peach: sprite(255, 179, 138),
  };
  const fireColors = ['gold', 'rose', 'blush', 'cream', 'peach'];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    cvs.width = W * DPR;
    cvs.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const count = Math.round(Math.min(220, (W * H) / 2600));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.3 + 0.3,
      ph: Math.random() * Math.PI * 2,
      sp: 0.6 + Math.random() * 1.8,
      gold: Math.random() < 0.18,
    }));
    if (heartOn) layoutHeart();
  }
  window.addEventListener('resize', resize);

  function heartXY(t) {
    return {
      x: 16 * Math.pow(Math.sin(t), 3),
      y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
    };
  }

  function layoutHeart() {
    const cx = W / 2;
    const cy = H * 0.36 + 10;
    const sc = Math.min(W, H) * 0.023;
    heartPts.forEach((p, i) => {
      const h = heartXY((i / heartPts.length) * Math.PI * 2);
      p.tx = cx + h.x * sc;
      p.ty = cy + h.y * sc;
    });
  }

  function formHeart() {
    heartOn = true;
    const n = 110;
    heartPts = Array.from({ length: n }, (_, i) => {
      const s = stars[Math.floor(Math.random() * stars.length)];
      return { x: s.x, y: s.y, tx: 0, ty: 0, delay: i * 14, born: performance.now(), ph: Math.random() * 6, spr: i % 3 === 0 ? 'rose' : 'gold' };
    });
    layoutHeart();
  }

  function releaseHeart() {
    heartPts.forEach((p) => {
      sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, life: 1, decay: 0.006 + Math.random() * 0.006, size: 10, spr: p.spr, g: -0.005 });
    });
    heartPts = [];
    heartOn = false;
  }

  function burst(x, y, heartShape = false) {
    const color = fireColors[Math.floor(Math.random() * fireColors.length)];
    const alt = fireColors[Math.floor(Math.random() * fireColors.length)];
    const n = heartShape ? 70 : 64;
    const speed = Math.min(W, H) / 150;
    for (let i = 0; i < n; i++) {
      let vx, vy;
      if (heartShape) {
        const h = heartXY((i / n) * Math.PI * 2);
        vx = (h.x / 16) * speed * 1.1;
        vy = (h.y / 16) * speed * 1.1;
      } else {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.75);
        vx = Math.cos(a) * v;
        vy = Math.sin(a) * v;
      }
      sparks.push({ x, y, vx, vy, life: 1, decay: 0.009 + Math.random() * 0.008, size: 9 + Math.random() * 6, spr: i % 4 === 0 ? alt : color, g: 0.03 });
    }
    Sound.pop();
  }


  function sparkleBurst(x, y, n = 22) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.6 + Math.random() * 2.2;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 1, decay: 0.014 + Math.random() * 0.012, size: 6 + Math.random() * 7, spr: i % 3 ? 'gold' : 'blush', g: 0.012 });
    }
  }

  function rocket(heartShape) {
    const x = W * (0.15 + Math.random() * 0.7);
    const ty = H * (0.12 + Math.random() * 0.35);
    sparks.push({ x, y: H + 10, vx: (Math.random() - 0.5) * 0.6, vy: -Math.sqrt(2 * 0.06 * (H - ty)), life: 1, decay: 0, size: 8, spr: 'cream', g: 0.06, rocket: true, heartShape });
  }

  function fireworks(count = 8, every = 650, hearts = true) {
    for (let i = 0; i < count; i++) setTimeout(() => rocket(hearts && i % 3 === 1), i * every + Math.random() * 300);
  }

  let lastShoot = 0;
  function frame(now) {
    ctx.clearRect(0, 0, W, H);
    const t = now / 1000;

    if (starAlpha > 0.01) {
      for (const s of stars) {
        const a = (0.35 + 0.65 * Math.abs(Math.sin(t * s.sp * 0.5 + s.ph))) * starAlpha;
        ctx.globalAlpha = a;
        if (s.gold) {
          const sz = s.r * 7;
          ctx.drawImage(SPR.gold, s.x - sz / 2, s.y - sz / 2, sz, sz);
        } else {
          ctx.fillStyle = '#fff6e8';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (starAlpha > 0.5 && now - lastShoot > 5000 + Math.random() * 6000) {
      lastShoot = now;
      const fromLeft = Math.random() < 0.5;
      shooting.push({ x: fromLeft ? Math.random() * W * 0.5 : W * (0.5 + Math.random() * 0.5), y: Math.random() * H * 0.4, vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 3), vy: 2.5 + Math.random() * 2, life: 1 });
    }
    shooting = shooting.filter((s) => s.life > 0);
    for (const s of shooting) {
      s.x += s.vx; s.y += s.vy; s.life -= 0.018;
      const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 12, s.y - s.vy * 12);
      g.addColorStop(0, `rgba(255,246,225,${s.life})`);
      g.addColorStop(1, 'rgba(255,246,225,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 12, s.y - s.vy * 12);
      ctx.stroke();
    }

    for (const p of heartPts) {
      const age = now - p.born - p.delay;
      if (age > 0) {
        p.x += (p.tx - p.x) * 0.045;
        p.y += (p.ty - p.y) * 0.045;
      }
      const a = 0.65 + 0.35 * Math.sin(t * 2.4 + p.ph);
      const sz = 13 + 3 * Math.sin(t * 2 + p.ph);
      ctx.globalAlpha = a;
      ctx.drawImage(SPR[p.spr], p.x - sz / 2, p.y - sz / 2, sz, sz);
    }

    const next = [];
    for (const p of sparks) {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + p.g;
      p.x += p.vx;
      p.y += p.vy;
      if (p.rocket) {
        if (p.vy >= -0.4) { burst(p.x, p.y, p.heartShape); continue; }
        ctx.globalAlpha = 0.9;
        ctx.drawImage(SPR.cream, p.x - 4, p.y - 4, 8, 8);
        ctx.globalAlpha = 0.25;
        ctx.drawImage(SPR.gold, p.x - 3, p.y + 6, 6, 10);
        next.push(p);
        continue;
      }
      p.life -= p.decay;
      if (p.life <= 0) continue;
      const sz = p.size * (0.4 + p.life * 0.6);
      ctx.globalAlpha = Math.min(1, p.life * 1.4);
      ctx.drawImage(SPR[p.spr], p.x - sz / 2, p.y - sz / 2, sz, sz);
      next.push(p);
    }
    sparks = next;
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);

  /* ---------------- moon ---------------- */
  const moon = $('#moon');
  const hint = $('#moonHint');
  let secretFound = false;
  const setMoon = (...cls) => {
    moon.classList.remove('top', 'heart');
    cls.forEach((c) => moon.classList.add(c));
  };

  let holdTimer = null;
  const startHold = (e) => {
    e.preventDefault();
    moon.classList.add('holding');
    holdTimer = setTimeout(openSecret, 1100);
  };
  const endHold = () => {
    moon.classList.remove('holding');
    clearTimeout(holdTimer);
  };
  moon.addEventListener('pointerdown', startHold);
  moon.addEventListener('pointerup', endHold);
  moon.addEventListener('pointerleave', endHold);
  moon.addEventListener('pointercancel', endHold);
  moon.addEventListener('contextmenu', (e) => e.preventDefault());

  function openSecret() {
    moon.classList.remove('holding');
    secretFound = true;
    hint.classList.remove('show');
    Sound.sparkle(true);
    $('#secret').classList.add('open');
  }
  $('#secret').addEventListener('click', () => {
    $('#secret').classList.remove('open');
    Sound.chime();
  });

  /* ---------------- countdown pill ---------------- */
  let currentScene = 's-envelope';
  const pill = $('#pill');
  let celebrated = false;
  let pillAllowed = false;
  let newYearAnnounced = isNewYear();

  function tick() {
    const left = msLeft();
    if (left > 0) {
      const txt = `2027 in ${fmt(left)}`;
      if (pillAllowed) { pill.textContent = txt; pill.classList.remove('hidden'); }
      $('#introClock').textContent = txt;
      $('#bigClock').textContent = fmt(left);
    } else {
      $('#introClock').textContent = 'Happy New Year, my love ✨';
      if (!newYearAnnounced) {
        newYearAnnounced = true;
        if (currentScene === 's-midnight' && !celebrated) {
          celebrate();
        } else if (currentScene !== 's-envelope') {
          pill.textContent = celebrated ? "It's officially 2027 ❤️" : "It's 2027 ❤️ keep going";
          pill.classList.remove('hidden');
          fireworks(4, 700, true);
          setTimeout(() => pill.classList.add('hidden'), 9000);
        }
      } else if (pill.textContent.startsWith('2027 in')) {
        pill.classList.add('hidden');
      }
    }
  }
  setInterval(tick, 250);
  tick();

  /* ---------------- scenes ---------------- */
  const enterHooks = {};

  function go(id) {
    if (id === currentScene) return;
    const from = $('#' + currentScene);
    from.classList.remove('active');
    currentScene = id;
    hint.classList.remove('show');
    Sound.chime();
    setTimeout(() => {
      $('#' + id).classList.add('active');
      if (enterHooks[id]) enterHooks[id]();
    }, 900);
  }

  $$('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

  /* 0 · envelope */
  const env = $('#envelope');
  env.addEventListener('click', async () => {
    if (env.classList.contains('open')) return;
    Sound.init();
    routeSong();
    try {
      song.muted = true;
      const p = song.play();
      if (p && p.then) p.then(() => { song.pause(); song.muted = false; song.currentTime = 0; }).catch(() => { song.muted = false; });
    } catch (e) {}
    env.classList.add('open');
    Sound.sparkle(true);
    Sound.startAmbient();
    await wait(2500);
    env.classList.add('zoom');
    $('#s-envelope').classList.add('leaving');
    Sound.chime();
    await wait(1200);
    go(isNewYear() ? 's-moons' : 's-intro');
  });

  /* 2 · two moons */
  enterHooks['s-moons'] = async () => {
    pill.classList.add('hidden');
    pillAllowed = false;
    const snaps = $('#snaps');
    await wait(900);
    snaps.classList.add('in');
    Sound.chime();
    await wait(4200);
    snaps.classList.add('merge');
    moon.classList.add('visible');
    Sound.sparkle(true);
    await wait(2600);
    snaps.style.visibility = 'hidden';
    setMoon('top');
    moon.classList.add('breathe');
    await wait(1400);
    $('#sameMoon').classList.add('show');
    await wait(2600);
    $('#toStars').classList.add('show');
    pillAllowed = true;
    setTimeout(() => { if (!secretFound) hint.classList.add('show'); }, 1500);
    setTimeout(() => hint.classList.remove('show'), 9500);
  };


  /* 3 · stars */
  const chapters = [
    { name: 'before we met', x: 80, y: 27 },
    { name: 'finally, us', x: 22, y: 40 },
    { name: 'Nainital', x: 80, y: 51.5 },
    { name: 'miles apart', x: 80, y: 72 },
    { name: 'just days ago', x: 26, y: 87 },
  ];
  const memories = [
    { ch: 0, x: 26, y: 28, lbl: 'among us', img: 'assets/amongus.jpg', title: 'Where it all began', text: 'Playing Among Us and flirting way more than playing. You were never the impostor, just the reason I kept joining.' },
    { ch: 0, x: 56, y: 34, lbl: 'first call', img: 'assets/call.jpg', title: 'Before we ever met', text: 'We hadn’t met yet, and somehow I already knew you like I’d known you my whole life.' },
    { ch: 1, x: 78, y: 41, lbl: 'first meeting', img: 'assets/hands.jpg', title: 'Our first meeting', text: 'We just couldn’t let go. Honestly, I still don’t want to.' },
    { ch: 1, x: 48, y: 47, lbl: 'first goodbye', img: 'assets/goodbye.jpg', title: 'Our first goodbye', text: 'The hardest goodbye. We were already planning the next hello before I even left.' },
    { ch: 2, x: 22, y: 53, lbl: 'the lake', img: 'assets/lake.jpg', title: 'Nainital · by the lake', text: 'Sitting by the lake, all the little fishes coming to our feet. I just wanted that moment to never end.' },
    { ch: 2, x: 46, y: 59, lbl: 'soft launch', img: 'assets/nainital.jpg', title: 'Nainital · our soft launch', text: 'Just our shadows, but the whole world could see it.' },
    { ch: 2, x: 74, y: 64, lbl: 'in my arms', img: 'assets/lift.jpg', title: 'Nainital · in my arms', text: 'The first time I picked you up and walked down that road. Your smile said everything.' },
    { ch: 3, x: 50, y: 71, lbl: 'roblox nights', img: 'assets/roblox.jpg', title: 'After Nainital', text: 'Missing you, so we played Roblox till late. Different screens, same silly us.' },
    { ch: 3, x: 22, y: 76.5, lbl: 'christmas', img: 'assets/christmas.jpg', title: 'Our Christmas', text: 'We couldn’t be together, so I made us together. Next Christmas, it’s the real thing.' },
    { ch: 4, x: 58, y: 83, lbl: 'scooty rides', img: 'assets/scooty.jpg', title: 'Just a few days ago', text: 'Scooty rides, Bareilly’s lovely weather, and you holding on. So much fun, and so much more to come.' },
  ];
  memories.forEach((m) => { const im = new Image(); im.src = m.img; });

  const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.8 4.2 7.3C19.5 16.4 12 21 12 21z';
  const field = $('#starField');
  const constel = $('#constellation');
  const chapterTags = chapters.map((c) => {
    const t = document.createElement('span');
    t.className = 'chapter-tag';
    t.style.left = c.x + '%';
    t.style.top = c.y + '%';
    t.textContent = c.name;
    field.appendChild(t);
    return t;
  });
  const lines = [];
  memories.forEach((m, i) => {
    if (i > 0) {
      const p = memories[i - 1];
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', p.x); l.setAttribute('y1', p.y);
      l.setAttribute('x2', m.x); l.setAttribute('y2', m.y);
      constel.appendChild(l);
      lines.push(l);
    }
    const b = document.createElement('button');
    b.className = 'star';
    b.dataset.i = i;
    b.style.left = m.x + '%';
    b.style.top = m.y + '%';
    b.innerHTML =
      '<span class="sw"><span class="ring"></span><span class="ring r2"></span>' +
      '<span class="orb"><i></i><i></i><i></i></span>' +
      '<svg class="spark" viewBox="0 0 24 24"><path d="M12 0C12.9 7.6 16.4 11.1 24 12 16.4 12.9 12.9 16.4 12 24 11.1 16.4 7.6 12.9 0 12 7.6 11.1 11.1 7.6 12 0Z"/></svg>' +
      `<svg class="sheart" viewBox="0 0 24 24"><path d="${HEART}"/></svg></span><span class="lbl">${m.lbl}</span>`;
    field.appendChild(b);
  });
  const starBtns = $$('.star');
  let seen = 0;
  let openIdx = -1;

  enterHooks['s-stars'] = () => {
    setTimeout(() => starBtns[0].classList.add('next'), 1600);
  };

  function markSeen(i) {
    if (i !== seen) return;
    starBtns[i].classList.remove('next');
    starBtns[i].classList.add('seen');
    chapterTags[memories[i].ch].classList.add('lit');
    if (i > 0) lines[i - 1].classList.add('drawn');
    seen++;
    if (seen < starBtns.length) starBtns[seen].classList.add('next');
  }

  function fillMemory(i) {
    const m = memories[i];
    $('#memImg').removeAttribute('src'); $('#memImg').src = m.img;
    $('#memChapter').textContent = `chapter ${m.ch + 1} · ${chapters[m.ch].name}`;
    $('#memTitle').textContent = m.title;
    $('#memText').textContent = m.text;
    $('#memCount').textContent=`${i + 1} of ${memories.length}`;
    $('#memNext').textContent = i === memories.length - 1 ? 'and the story goes on ♥' : 'next memory ➝';
  }

  function openMemory(i) {
    openIdx = i;
    fillMemory(i);
    $('#memory').classList.add('open');
  }

  function closeMemory() {
    $('#memory').classList.remove('open');
    Sound.chime();
    if (seen >= starBtns.length && !$('#toSong').classList.contains('show')) {
      setTimeout(() => { Sound.sparkle(true); $('#toSong').classList.add('show'); }, 1400);
    }
  }

  function nextMemory() {
    markSeen(openIdx);
    const r = starBtns[openIdx].querySelector('.sw').getBoundingClientRect();
    sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 14);
    if (openIdx >= memories.length - 1) { closeMemory(); return; }
    const pol = $('#polaroid');
    pol.classList.remove('swap');
    void pol.offsetWidth;
    pol.classList.add('swap');
    Sound.sparkle(true);
    setTimeout(() => {
      openIdx = Math.min(openIdx + 1, seen);
      fillMemory(openIdx);
    }, 300);
  }

  starBtns.forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    const r = b.querySelector('.sw').getBoundingClientRect();
    sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 26);
    Sound.sparkle(true);
    setTimeout(() => openMemory(i), 350);
  }));

  $('#memNext').addEventListener('click', (e) => { e.stopPropagation(); nextMemory(); });
  $('#memClose').addEventListener('click', (e) => { e.stopPropagation(); markSeen(openIdx); closeMemory(); });
  $('#memory').addEventListener('click', (e) => {
    if (e.target.closest('#polaroid')) { nextMemory(); return; }
    markSeen(openIdx);
    closeMemory();
  });

  let touchX = null;
  $('#memory').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  $('#memory').addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (dx < -50) nextMemory();
  });

  /* 4 · song + five things */
  const loves = [
    'Your smile.<br>It is honestly out of this world.',
    'The way you laugh.<br>You never liked it, but I fell in love with you the first time I heard it.',
    'The way you think.<br>So cool, so charming.',
    'To me, you are the most beautiful girl in the world, and your smile is the most beautiful sight in it.',
    'The way you make me feel.<br>Loved, safe, and so happy I found my person.',
  ];
  const words = ['one', 'two', 'three', 'four', 'five'];
  const garland = $('#garland');
  const hangSpec = [
    { x: 0.1, len: 40, sw: 3.1 }, { x: 0.3, len: 72, sw: 3.7 }, { x: 0.5, len: 52, sw: 3.3 },
    { x: 0.7, len: 80, sw: 3.9 }, { x: 0.9, len: 46, sw: 3.5 },
  ];
  const hangs = hangSpec.map((h, i) => {
    const t = h.x;
    const y = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * 46 + t * t * 4;
    const el = document.createElement('div');
    el.className = 'hang';
    el.style.cssText = `left:${t*100}%;top:${y - 1}px;--len:${h.len}px;--sw:${h.sw}s;--sd:${-i * 0.7}s`;
    el.innerHTML = `<button class="hb" aria-label="heart ${i+1}"><svg viewBox="0 0 24 24"><path class="h-fill"d="${HEART}"/><ellipse class="h-shine" cx="7.6" cy="8.8" rx="2.1" ry="1.2" transform="rotate(-38 7.6 8.8)"/></svg></button>`;
    garland.appendChild(el);
    return el;
  });
  let loveIdx = 0;

  function popHeart(el, big) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    const hb = el.querySelector('.hb');
    const n = big ? 10 : 4;
    for (let k = 0; k < n; k++) {
      const m = document.createElement('span');
      m.className = 'mini';
      m.textContent = k % 3 === 2 ? '✦' : '♥';
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.5;
      const d = 40 + Math.random() * 45;
      m.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      m.style.setProperty('--dy', `${Math.sin(a) * d - 20}px`);
      m.style.setProperty('--rot', `${(Math.random() - 0.5) * 90}deg`);
      m.style.fontSize = `${10 + Math.random() * 10}px`;
      hb.appendChild(m);
      setTimeout(() => m.remove(), 1400);
    }
    if (big) {
      const r = hb.getBoundingClientRect();
      sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 18);
    }
  }

  function showNote(num, html) {
    const old = $('#note');
    old.removeAttribute('id');
    old.classList.remove('in');
    old.classList.add('out');
    setTimeout(() => old.remove(), 800);
    const n = document.createElement('div');
    n.className = 'note in';
    n.id = 'note';
    n.style.setProperty('--tilt', `${(Math.random() * 4 - 2).toFixed(1)}deg`);
    n.innerHTML = `<span class="tape"></span><p class="note-num hand">${num}</p><p class="note-text">${html}</p>`;
    $('#noteWrap').appendChild(n);
  }

  enterHooks['s-song'] = () => {
    setTimeout(() => hangs[0].classList.add('next'), 3800);
  };
  $('#toSong').addEventListener('click', playSong);

  function nextLove() {
    if (loveIdx >= loves.length) return;
    const i = loveIdx++;
    const el = hangs[i];
    el.classList.remove('next');
    el.classList.add('on');
    popHeart(el, true);
    if (Sound.ctx) {
      Sound.bell([72, 74, 76, 79, 81][i], Sound.ctx.currentTime + 0.01, 0.09);
      Sound.bell([79, 81, 84, 86, 88][i], Sound.ctx.currentTime + 0.14, 0.06);
    }
    setTimeout(() => showNote(words[i], loves[i]), 250);
    if (loveIdx < loves.length) {
      setTimeout(() => hangs[loveIdx].classList.add('next'), 1600);
    } else {
      setTimeout(() => { Sound.sparkle(true); $('#toLetter').classList.add('show'); }, 2800);
    }
  }
  hangs.forEach((h, i) => h.querySelector('.hb').addEventListener('click', (e) => {
    e.stopPropagation();
    if (i === loveIdx) nextLove();
    else { popHeart(h, false); Sound.chime(); }
  }));
  $('#noteWrap').addEventListener('click', nextLove);

  /* 5 · letter */
  const letterText =
`Juhi,

Before we ever met, I already knew your laugh by heart. Somewhere between that first video call and that goodbye we both hated, you became my person.

This year gave me you. Your smile, your laugh, the way you think, and the way you make me feel at home.

I'm not always good at saying it out loud, so here it is in writing: I love you more than you know. And I'm already dreaming of, and quietly planning, every New Year from now on with you right by my side.

Happy New Year, meri chaand.

Always yours,
Ashwini`;


  let typing = false;
  enterHooks['s-letter'] = async () => {
    const box = $('#letter');
    const paper = $('.paper');
    typing = true;
    await wait(1000);
    let out = '';
    for (let i = 0; i < letterText.length; i++) {
      const ch = letterText[i];
      out += ch;
      box.innerHTML = escapeHtml(out) + '<span class="caret"></span>';
      paper.scrollTop = paper.scrollHeight;
      if (typeFast) continue;
      let d = 38;
      if (ch === '.' || ch === ':') d = 380;
      else if (ch === ',') d = 180;
      else if (ch === '\n') d = 260;
      await wait(d);
    }
    box.innerHTML = escapeHtml(out);
    typing = false;
    $('#tapSkip').classList.add('gone');
    Sound.sparkle(false);
    setTimeout(() => $('#toMidnight').classList.add('show'), 1600);
  };
  $('.paper').addEventListener('click', () => { if (typing) typeFast = true; });
  const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* 6 · midnight */
  enterHooks['s-midnight'] = () => {
    pill.classList.add('hidden');
    pillAllowed = false;
    if (isNewYear()) {
      $('#waitBox').classList.add('gone');
      setTimeout(celebrate, 400);
    }
  };
  $('#skipWait').addEventListener('click', () => celebrate());

  async function celebrate() {
    if (celebrated) return;
    celebrated = true;
    $('#waitBox').classList.add('gone');
    if (song.paused || songFading) Sound.startAmbient();
    Sound.sparkle(true);
    setMoon('heart');
    await wait(900);
    formHeart();
    await wait(2600);
    Sound.sparkle(true);
    $('#hny').classList.add('show');
    fireworks(9, 600, true);
    await wait(2200);
    $('#ours').classList.add('show');
    await wait(3800);
    $('#toAsk').classList.add('show');
  }

  enterHooks['s-ask'] = () => {
    releaseHeart();
    setMoon('top');
  };

  /* 7 · the question */
  const no = $('#no');
  const noLines = ['No', 'Are you sure? 🥺', 'Think again…', 'Not an option 😌', 'Okay fine, Yes ❤️'];
  let noTries = 0;
  function dodge(e) {
    if (noTries >= noLines.length - 1) return;
    e.preventDefault();
    e.stopPropagation();
    noTries++;
    no.textContent = noLines[noTries];
    const r = no.getBoundingClientRect();
    if (!no.classList.contains('loose')) {
      no.style.left = r.left + 'px';
      no.style.top = r.top + 'px';
      no.classList.add('loose');
      void no.offsetWidth;
    }
    const pad = 20;
    const maxX = window.innerWidth - r.width - pad;
    const maxY = window.innerHeight - r.height - pad - 40;
    let x, y, tries = 0;
    const yes = $('#yes').getBoundingClientRect();
    do {
      x = pad + Math.random() * Math.max(0, maxX - pad);
      y = pad + 60 + Math.random() * Math.max(0, maxY - pad - 60);
      tries++;
    } while (tries < 20 && Math.abs(x - yes.left) < 140 && Math.abs(y - yes.top) < 80);
    no.style.left = x + 'px';
    no.style.top = y + 'px';
    Sound.chime();
  }
  no.addEventListener('pointerdown', dodge);
  no.addEventListener('mouseenter', dodge);
  no.addEventListener('click', (e) => {
    if (noTries >= noLines.length - 1) sayYes();
    else dodge(e);
  });
  $('#yes').addEventListener('click', sayYes);

  let saidYes = false;
  function sayYes() {
    if (saidYes) return;
    saidYes = true;
    no.style.display = 'none';
    Sound.sparkle(true);
    document.body.classList.add('dawn');
    fadeStars(0.15, 5000);
    fireworks(6, 500, true);
    setTimeout(() => go('s-dawn'), 1200);
  }

  function fadeStars(to, ms) {
    const from = starAlpha;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      starAlpha = from + (to - from) * k;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* 8 · dawn */
  enterHooks['s-dawn'] = () => {
    setTimeout(() => fireworks(5, 900, true), 6500);
    setTimeout(() => { if (!secretFound) hint.classList.add('show'); }, 11000);
  };
  $('#replaySong').addEventListener('click', playSong);
  $('#again').addEventListener('click', () => {
    location.href = location.pathname + location.search;
  });

  document.addEventListener('visibilitychange', () => {
    if (!Sound.ctx) return;
    if (document.hidden) Sound.ctx.suspend();
    else Sound.ctx.resume();
  });
})();



