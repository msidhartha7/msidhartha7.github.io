/* The coffee bench: pick a bag, grind, pour, sip. Drawn on one canvas. */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('scene'), ctx = canvas.getContext('2d'), bench = $('bench');
  const say = $('say'), hold = $('hold'), card = $('card');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const INK = '#232867', YELLOW = '#F5C451', PERI = '#5A62E6', COFFEE = '#3A41B8', PAPER = '#FFFFFF', STEEL = '#C9CDFF', DARK = '#8F96F5';
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

  const P = [
    { id: 'investorsync', name: 'Investorsync', bag: PERI, fg: '#fff', weight: '221,000 investor profiles. Heavy bag.' },
    { id: 'gopay', name: 'GoPay', bag: '#0F6B80', fg: '#fff', weight: '35 million people a month. The scale is struggling.' },
    { id: 'pipli', name: 'Pipli', bag: '#1B1F4B', fg: '#fff', liquid: '#1B1F4B', weight: 'One child, one grandmother and a dog.' },
    { id: 'pause', name: 'Pause & Pitch', bag: '#F2B233', fg: INK, weight: 'Nothing... wait for it... still nothing.' },
    { id: 'invoice', name: 'Invoice App', bag: PAPER, fg: INK, weight: '48 hours, start to finish.' },
    { id: 'grimlock', name: 'Grimlock', bag: '#A8326A', fg: '#fff', weight: '256 bits exactly. It won’t say what’s inside.' },
    { id: 'jullay', name: 'Jullay', bag: '#27703F', fg: '#fff', liquid: '#27703F', weight: '49 library books and one good flat white.' }
  ];

  /* ---------- layout ---------- */
  let L, view = 1, dpr = 1, ox = 0; // ox centres the scene; the counter runs edge to edge
  const layout = () => {
    const w = bench.clientWidth, wide = w >= 720;
    L = wide ? {
      wide, W: 1200, H: 560, s: 1, ks: 1, floor: 500,
      hooks: P.map((_, i) => ({ x: 74 + i * 100, y: 26 })), rails: [[20, 728, 26]],
      grinder: 200, brew: 520, kettle: 742, tray: [858, 1176, 500], lamp: { x: 905, y: 128 }, sign: { x: 1075, y: 190 }
    } : {
      wide, W: 420, H: 640, s: .86, ks: .7, floor: 500,
      hooks: P.map((_, i) => i < 4 ? { x: 57 + i * 102, y: 18 } : { x: 57 + (i - 4) * 102, y: 142 }), rails: [[8, 412, 18], [8, 312, 142]],
      grinder: 72, brew: 222, kettle: 354, tray: [16, 404, 606], lamp: { x: 364, y: 214 }, sign: null
    };
    dpr = Math.min(2, devicePixelRatio || 1);
    view = wide ? Math.min(w / L.W, 1.25, Math.max(.6, (innerHeight - 178) / L.H)) : w / L.W;
    ox = (w / view - L.W) / 2;
    const c = document.querySelector('.counter').style;
    c.left = wide ? (ox + 812) * view + 'px' : ''; c.top = wide ? 268 * view + 'px' : ''; c.width = wide ? 350 * view + 'px' : '';
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(L.H * view * dpr);
    canvas.style.height = L.H * view + 'px';
    bags.forEach((b, i) => { b.hook = L.hooks[i]; if (b.mode !== 'drag') { b.x = b.hook.x; b.y = b.hook.y; b.r = 0; b.mode = 'hang'; } });
    placeButtons(); trayCups.forEach((c, i) => { c.x = slot(i); });
    if (S.cup.mode === 'brew') Object.assign(S.cup, cupHome());
    S.kettle = kettleRest(); dirty = true;
  };

  /* ---------- state ---------- */
  const bags = P.map(p => ({ p, x: 0, y: 0, r: 0, vr: 0, mode: 'hang', tip: 0, done: false, empty: false }));
  const S = { phase: 'idle', bag: null, grind: 0, wheel: 0, spin: 0, bed: 0, fill: 0, over: 0, dry: 0, started: false, holding: false, flow: 0,
    night: 0, whistle: 0, slosh: 0, vslosh: 0, cup: { mode: 'brew', x: 0, y: 0, k: 1 }, kettle: null, scale: null, clock: 0, pauses: 0, swing: 0, vswing: 0 };
  const beans = [], bits = [], trayCups = [];
  let dirty = true, tweens = [], special = false, served = 0;

  const cupHome = () => ({ x: L.brew, y: L.floor - 26 * L.s, k: L.s });
  const kettleRest = () => ({ x: L.kettle, y: L.floor, r: 0 });
  const slot = i => { const n = P.length + 1, [a, b] = L.tray; return a + (b - a) * (i + .5) / n; };
  const tween = (ms, fn, done) => { if (still.matches) { fn(1); done && done(); return; } tweens.push({ t: 0, ms, fn, done }); };
  const status = t => { say.textContent = t; };

  /* ---------- sound ---------- */
  let ac = null, soundOn = false, pourGain, grindGain;
  const noise = (type, freq, q) => {
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    src.connect(f).connect(g).connect(ac.destination); src.start();
    return g.gain;
  };
  const ping = (freq, len = .3, vol = .1, type = 'sine', to = freq) => {
    if (!soundOn || !ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  };
  const clink = (v = 1) => { ping(2100 + rand(-120, 120), .5, .07 * v); ping(3420, .3, .035 * v); };
  const hush = () => { if (ac) { pourGain.setTargetAtTime(0, ac.currentTime, .04); grindGain.setTargetAtTime(0, ac.currentTime, .04); } };
  $('sound').addEventListener('click', e => {
    soundOn = !soundOn;
    if (soundOn && !ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); pourGain = noise('bandpass', 1500, .8); grindGain = noise('lowpass', 520, 2); }
    if (soundOn) { ac.resume(); clink(); } else hush();
    e.currentTarget.textContent = soundOn ? 'Mute' : 'Sound';
  });

  /* ---------- lights ---------- */
  let night = false;
  const setNight = on => {
    night = on; document.documentElement.classList.toggle('night', on);
    $('light').textContent = on ? 'Day' : 'Night';
    ping(on ? 420 : 620, .08, .06, 'square');
    if (still.matches) S.night = on ? 1 : 0;
    dirty = true;
  };
  $('light').addEventListener('click', () => { S.vswing += .05; setNight(!night); });

  /* ---------- the brew ---------- */
  const setHold = label => { hold.hidden = !label; if (label) hold.textContent = label; };
  const pick = i => {
    if (card.open) return;
    if (S.phase !== 'idle') { status(`One cup at a time. ${S.bag.p.name} is still brewing.`); ping(180, .15, .08, 'triangle'); return; }
    const b = bags[i];
    S.bag = b; S.scale = null;
    if (still.matches) { S.fill = 1; S.phase = 'serve'; serve('A cup of ' + b.p.name + ', already poured for you.'); return; }
    if (!L.wide) { const r = canvas.getBoundingClientRect(); if (r.bottom > innerHeight - 90) bench.scrollIntoView({ block: 'end' }); }
    S.phase = 'load'; b.mode = 'tween';
    status(`${b.p.name}, good pick.`);
    const x0 = b.x, y0 = b.y, r0 = b.r, gx = L.grinder + 40 * L.s, gy = L.floor - 335 * L.s;
    tween(620, t => { const e = ease(t); b.x = x0 + (gx - x0) * e; b.y = y0 + (gy - y0) * e - Math.sin(t * Math.PI) * 24; b.r = r0 + (0 - r0) * e; },
      () => tween(380, t => { b.r = 2.15 * ease(t); }, () => {
        let n = 0;
        const drop = setInterval(() => {
          beans.push({ x: L.grinder + rand(-20, 20) * L.s, y: L.floor - 262 * L.s, vx: rand(-40, 10), vy: rand(20, 90), a: rand(0, TAU) });
          if (n % 4 === 0) ping(rand(500, 900), .05, .03, 'triangle');
          if (++n >= 22) {
            clearInterval(drop); b.empty = true;
            const x1 = b.x, y1 = b.y;
            tween(700, t => { const e = ease(t); b.x = x1 + (b.hook.x - x1) * e; b.y = y1 + (b.hook.y - y1) * e; b.r = 2.15 * (1 - e); }, () => { b.mode = 'hang'; b.vr = 1.6; });
            S.phase = 'grind'; S.grind = 0; setHold('Hold to grind'); status(L.wide ? 'Now grind. Spin the wheel, or hold the button.' : 'Now grind. Spin the wheel or hold this.');
            if (document.activeElement && document.activeElement.closest('#bags')) hold.focus({ preventScroll: true });
          }
        }, 32);
      }));
  };

  const startPour = () => {
    S.phase = 'pour'; S.bed = S.fill = S.over = S.dry = S.flow = S.pauses = 0; S.started = false; S.holding = false; beans.length = 0;
    setHold('Hold to pour');
    const id = S.bag.p.id;
    status(id === 'pause' ? 'Pour, then pause. It only drips when you stop.' : id === 'grimlock' ? 'Pour gently. It may come out scrambled.' : 'Hold to pour. Ease off before it spills.');
    if (id === 'pipli' && !night) { S.autoNight = true; setNight(true); }
  };

  const finish = () => {
    S.phase = 'serve'; S.holding = false; setHold(null); hush();
    const id = S.bag.p.id;
    serve(id === 'pause' ? 'You left room. That was the whole trick.'
      : S.over > .7 ? 'You poured like you had a train to catch. It’s strong.'
      : S.dry > 2.2 ? 'Very patient. It went a little cold, but very patient.'
      : 'That was a proper pour.');
  };

  const serve = line => {
    status('Here you go.');
    const c = S.cup, h = cupHome(), k = L.s * 1.7;
    c.mode = 'serve';
    tween(650, t => { const e = ease(t); c.x = h.x + (L.W / 2 - h.x) * e; c.y = h.y + (L.H * .82 - h.y) * e; c.k = h.k + (k - h.k) * e; S.vslosh += .06 * Math.sin(t * 9); },
      () => setTimeout(() => openCard(S.bag.p, line), still.matches ? 0 : 260));
  };

  /* ---------- cards ---------- */
  const openCard = (p, line) => {
    const src = document.querySelector(`[data-project="${p.id}"]`), body = $('card-body');
    body.replaceChildren(...[...src.children].map(n => n.cloneNode(true)));
    body.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    body.querySelector('h2, h3').id = 'card-title';
    Toys.mount(body);
    if (p.id === 'grimlock') scramble(body.querySelector('.words'));
    $('card-pour').textContent = line; $('card-close').textContent = S.phase === 'serve' ? 'Put it on the tray' : 'Close';
    card.showModal(); card.scrollTop = 0;
  };
  // Grimlock arrives unreadable. Screen readers still get the real words.
  const scramble = box => {
    const real = [...box.childNodes], mess = document.createElement('div'), btn = document.createElement('button');
    const text = box.textContent.replace(/\s+/g, ' ').trim().slice(0, 170), abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz0123456789+/';
    const code = document.createElement('p'); code.className = 'cipher'; code.setAttribute('aria-hidden', 'true');
    const mix = n => [...text].map((ch, i) => i < n ? ch : abc[Math.floor(Math.random() * abc.length)]).join('');
    code.textContent = mix(0); btn.type = 'button'; btn.className = 'btn do'; btn.textContent = 'Unlock this cup';
    const title = document.createElement('h3'); title.id = 'card-title'; title.textContent = 'Grimlock';
    mess.append(title, code, btn); box.replaceChildren(mess); mess.className = 'toy';
    btn.addEventListener('click', () => {
      let n = still.matches ? text.length : 0; btn.disabled = true; ping(300, .5, .08, 'square', 900);
      const t = setInterval(() => { n += 6; code.textContent = mix(n); if (n >= text.length) { clearInterval(t); box.replaceChildren(...real); clink(); const a = box.querySelector('a'); a && a.focus({ preventScroll: true }); } }, 30);
    });
  };
  const openSpecial = () => {
    const h = document.createElement('h2'), p = document.createElement('p'), q = document.createElement('p'), a = document.createElement('a');
    h.id = 'card-title'; h.textContent = 'House special'; p.className = 'lead';
    p.textContent = 'You brewed all seven. This last one is yours, and it isn’t on the menu.';
    q.textContent = 'So, what are you building? If I can help you raise for it, ship it, or argue about grind size, write to me.';
    a.className = 'btn big'; a.href = 'mailto:mallicksidhartha7@gmail.com?subject=I%20brewed%20all%20seven'; a.textContent = 'Email me';
    const w = document.createElement('p'); w.append(a);
    $('card-body').replaceChildren(h, p, q, w); $('card-pour').textContent = 'On the house.'; $('card-close').textContent = 'Back to the bench';
    card.showModal();
  };
  // Clicking the dimmed area outside closes the card.
  card.addEventListener('click', e => {
    if (e.target !== card) return;
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) card.close();
  });
  card.addEventListener('close', () => {
    $('card-body').replaceChildren();
    if (S.phase !== 'serve') return;
    const b = S.bag, c = S.cup, from = { x: c.x, y: c.y, k: c.k };
    if (S.autoNight) { S.autoNight = false; if (night) setNight(false); }
    const land = () => {
      S.phase = 'idle'; S.bag = null; S.fill = 0; S.bed = 0; c.mode = 'brew'; Object.assign(c, cupHome()); b.empty = false;
      if (served === P.length && !special) {
        special = true; trayCups.push({ special: true, x: slot(P.length), vx: 0, tilt: 0 });
        status('All seven. There’s one more cup on the tray, and it’s for you.');
        setTimeout(() => { if (!card.open) openSpecial(); }, still.matches ? 0 : 900);
      } else status(served === P.length ? 'Fresh cup. Tap anything on the tray to sip it again.' : served === 1 ? 'First cup down. Six more bags on the hook.' : `${served} down, ${P.length - served} to go.`);
      const again = bags[(P.indexOf(b.p) + 1) % P.length].btn; if (!document.activeElement || document.activeElement === document.body || document.activeElement === hold) again.focus({ preventScroll: true });
      dirty = true;
    };
    if (b.done) { tween(300, t => { c.k = from.k * (1 - t); }, land); return; }
    b.done = true; const i = served++; b.btn.textContent = `Brew ${b.p.name} again`;
    const tx = slot(i), ty = L.tray[2];
    tween(620, t => { const e = ease(t); c.x = from.x + (tx - from.x) * e; c.y = from.y + (ty - from.y) * e - Math.sin(t * Math.PI) * 60; c.k = from.k + (.4 * L.s - from.k) * e; },
      () => { trayCups.push({ p: b.p, x: tx, vx: 0, tilt: 0 }); const prev = trayCups[i - 1]; if (prev) { prev.vx = -46; } clink(); land(); });
  });

  /* ---------- buttons over the canvas (keyboard and screen readers) ---------- */
  bags.forEach((b, i) => {
    b.btn = document.createElement('button'); b.btn.type = 'button'; b.btn.textContent = `Brew ${b.p.name}`;
    b.btn.addEventListener('click', () => pick(i)); $('bags').append(b.btn);
  });
  const placeButtons = () => bags.forEach(b => Object.assign(b.btn.style, {
    left: (ox + b.hook.x - 44 * L.s) * view + 'px', top: (b.hook.y + 10 * L.s) * view + 'px', width: 88 * L.s * view + 'px', height: 116 * L.s * view + 'px' }));
  const stopHold = Toys.holdable(hold, () => { S.holding = true; }, () => { S.holding = false; });

  /* ---------- pointer ---------- */
  let grab = null;
  const at = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / view - ox, y: (e.clientY - r.top) / view }; };
  const near = (p, x, y, rx, ry = rx) => Math.abs(p.x - x) < rx && Math.abs(p.y - y) < ry;
  const wheelAt = () => ({ x: L.grinder, y: L.floor - 66 * L.s });
  const hit = p => {
    const s = L.s, w = wheelAt();
    if (S.phase === 'grind' && near(p, w.x, w.y, 72 * s, 74 * s)) return { t: 'wheel' };
    if (S.phase === 'pour' && near(p, L.brew + 30 * s, L.floor - 190 * s, 170 * s, 180 * s)) return { t: 'pour' };
    for (let i = bags.length - 1; i >= 0; i--) if (bags[i].mode === 'hang' && near(p, bags[i].x, bags[i].y + 68 * s, 45 * s, 60 * s)) return { t: 'bag', i };
    for (const c of trayCups) if (near(p, c.x, L.tray[2] - 20 * s, 21 * s, 30 * s)) return { t: 'cup', c };
    if (near(p, S.kettle.x, S.kettle.y - 50 * s, 68 * s, 60 * s)) return { t: 'kettle' };
    if (near(p, L.lamp.x, L.lamp.y + 12, 52 * s, 62 * s)) return { t: 'lamp' };
    return null;
  };
  canvas.addEventListener('touchstart', e => { if (hit(at(e.touches[0]))) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    const p = at(e), h = hit(p); if (!h) return;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    grab = { ...h, p0: p, p, moved: false };
    if (h.t === 'wheel') { const w = wheelAt(); grab.a = Math.atan2(p.y - w.y, p.x - w.x); }
    if (h.t === 'pour') S.holding = true;
  });
  canvas.addEventListener('pointermove', e => {
    const p = at(e);
    if (!grab) { const h = hit(p); canvas.style.cursor = h ? (h.t === 'bag' || h.t === 'wheel' ? 'grab' : 'pointer') : ''; return; }
    if (Math.hypot(p.x - grab.p0.x, p.y - grab.p0.y) > 6 / Math.min(1, view)) grab.moved = true;
    if (grab.t === 'wheel') {
      const w = wheelAt(), a = Math.atan2(p.y - w.y, p.x - w.x); let d = a - grab.a;
      if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
      grab.a = a; turn(d);
    }
    if (grab.t === 'bag' && grab.moved && S.phase === 'idle') {
      const b = bags[grab.i]; b.mode = 'drag'; b.vr += (p.x - grab.p.x) * -.012; b.x = p.x; b.y = p.y - 55 * L.s; canvas.style.cursor = 'grabbing';
    }
    grab.p = p; dirty = true;
  });
  const release = e => {
    if (!grab) return;
    const g = grab, p = g.p, cancelled = e.type === 'pointercancel'; grab = null; canvas.style.cursor = '';
    if (g.t === 'pour') S.holding = false;
    if (g.t === 'bag') {
      const b = bags[g.i];
      if (b.mode === 'drag') {
        if (!cancelled && Math.abs(p.x - L.grinder) < 95 * L.s && p.y > L.floor - 380 * L.s) return pick(g.i);
        const onScale = !cancelled && Math.abs(p.x - L.brew) < 105 * L.s && p.y > L.floor - 330 * L.s;
        if (onScale) { status(`On the scale: ${b.p.weight}`); S.scale = b.p.name; clink(.6); }
        else status('Drop it on the grinder to brew it, or on the scale to weigh it.');
        const x0 = b.x, y0 = b.y; b.mode = 'tween';
        const home = () => tween(480, t => { const k = ease(t), x = onScale ? L.brew : x0, y = onScale ? L.floor - 246 * L.s : y0; b.x = x + (b.hook.x - x) * k; b.y = y + (b.hook.y - y) * k; }, () => { b.mode = 'hang'; b.vr = 2; S.scale = null; });
        if (onScale) tween(180, t => { b.x = x0 + (L.brew - x0) * t; b.y = y0 + (L.floor - 246 * L.s - y0) * t; b.r *= 1 - t; }, () => setTimeout(home, 1500)); else home();
      } else if (!g.moved && !cancelled) pick(g.i);
    }
    if (g.moved || cancelled) return;
    if (g.t === 'kettle') { S.whistle = 1.3; ping(1500, 1.1, .05, 'sine', 2300); if (S.phase === 'idle') status('It’s hot. It’s been hot for a while, actually.'); }
    if (g.t === 'lamp') { S.vswing += .09; setNight(!night); }
    if (g.t === 'cup') { g.c.tilt = .5; clink(); if (g.c.special) openSpecial(); else if (S.phase !== 'serve') openCard(g.c.p, 'Another sip.'); }
    dirty = true;
  };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  const turn = d => {
    if (S.phase !== 'grind') return;
    S.wheel += d; S.spin = clamp(S.spin + Math.abs(d) * .5, 0, 1); S.grind += Math.abs(d) / (TAU * 4);
    const left = Math.ceil(22 * (1 - S.grind));
    while (beans.length > Math.max(0, left)) { // the lowest bean goes first
      let k = 0; beans.forEach((b, i) => { if (b.y > beans[k].y) k = i; }); beans.splice(k, 1);
    }
    for (let i = Math.abs(d) * 7; i > Math.random(); i--) {
      const x = L.grinder + 62 * L.s, y = L.floor - 92 * L.s, T = rand(.55, .7), tx = L.brew + rand(-26, 26) * L.s, ty = L.floor - 236 * L.s;
      bits.push({ k: 'ground', x, y, vx: (tx - x) / T, vy: (ty - y) / T - 450 * T, g: 900, life: T });
    }
    if (S.grind >= 1) { S.holding = false; stopHold(); startPour(); }
  };

  /* ---------- physics ---------- */
  const hopperPush = b => {
    const s = L.s, gx = L.grinder, top = L.floor - 215 * s, bot = L.floor - 140 * s, r = 7 * s;
    // Sloping walls: half-width shrinks from 60 to 16 between top and bottom.
    const k = clamp((b.y - top) / (bot - top)), half = (60 - 44 * k) * s - r, dx = b.x - gx;
    if (b.y > top - 30 * s && Math.abs(dx) > half) { b.x = gx + Math.sign(dx) * half; if (b.vx * dx > 0) b.vx *= -.35; b.vx -= Math.sign(dx) * 14; }
    if (b.y > bot - r) { b.y = bot - r; b.vy *= -.25; }
  };
  const update = dt => {
    S.clock += dt;
    tweens = tweens.filter(t => { t.t += dt * 1000; const k = clamp(t.t / t.ms); t.fn(k); if (k === 1) { t.over = true; } return !t.over || (t.done && queue.push(t.done), false); });
    while (queue.length) queue.shift()();

    S.night += ((night ? 1 : 0) - S.night) * Math.min(1, dt * 6);
    S.vswing += -S.swing * 14 * dt; S.vswing *= 1 - 1.2 * dt; S.swing += S.vswing * dt * 6;
    S.vslosh += -S.slosh * 60 * dt; S.vslosh *= 1 - 2.6 * dt; S.slosh = clamp(S.slosh + S.vslosh * dt * 8, -.3, .3);
    S.whistle = Math.max(0, S.whistle - dt);

    for (const b of bags) if (b.mode === 'hang' || b.mode === 'drag') { b.vr += -b.r * 38 * dt; b.vr *= 1 - 2 * dt; b.r = clamp(b.r + b.vr * dt, -1, 1); }

    // beans
    if (S.phase === 'grind' && S.holding) turn(dt * 9);
    S.spin *= 1 - 3.5 * dt;
    const R = 13 * L.s;
    for (let n = 0; n < 2; n++) {
      const h = dt / 2;
      for (const b of beans) {
        b.vy += 900 * h; if (S.spin > .05) { b.vx += rand(-1, 1) * 900 * S.spin * h * 4; b.vy -= Math.random() * 1500 * S.spin * h; b.a += S.spin * h * 8; }
        b.vx *= .985; b.x += b.vx * h; b.y += b.vy * h; hopperPush(b);
      }
      for (let i = 0; i < beans.length; i++) for (let j = i + 1; j < beans.length; j++) {
        const a = beans[i], b = beans[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01;
        if (d < R) { const m = (R - d) / d / 2, ix = dx * m, iy = dy * m; a.x -= ix; a.y -= iy; b.x += ix; b.y += iy; a.vx -= ix * 5; a.vy -= iy * 5; b.vx += ix * 5; b.vy += iy * 5; a.vy *= .94; b.vy *= .94; }
      }
    }

    // pour
    const s = L.s, id = S.bag && S.bag.p.id, pouring = S.phase === 'pour' && S.holding;
    const kt = S.phase === 'pour' ? { x: L.brew - 8 * s + 107 * L.ks, y: L.floor - 295 * s + 43 * L.ks, r: pouring ? -.38 : -.06 } : kettleRest(), kk = Math.min(1, dt * 9);
    S.kettle.x += (kt.x - S.kettle.x) * kk; S.kettle.y += (kt.y - S.kettle.y) * kk; S.kettle.r += (kt.r - S.kettle.r) * kk;
    S.flow += ((pouring && S.kettle.r < -.24 ? 1 : 0) - S.flow) * Math.min(1, dt * 12);
    let drip = 0;
    if (S.phase === 'pour') {
      if (S.flow > .3) { S.bed += 1.05 * S.flow * dt; S.started = true; }
      if (S.bed > 1) {
        S.over += dt; S.bed = 1;
        if (Math.random() < dt * 40) bits.push({ k: 'splash', x: L.brew + (Math.random() < .5 ? -1 : 1) * 56 * s, y: L.floor - 228 * s, vx: rand(-130, 130), vy: rand(-190, -60), g: 900, life: .7 });
        if (id !== 'pause') status('Easy! It’s spilling.');
      }
      if (S.bed > .03 && !(id === 'pause' && S.flow > .3)) {
        drip = (.2 + .16 * S.bed) * dt; S.bed = Math.max(0, S.bed - drip * 1.25); S.fill += drip * .85;
        S.vslosh += rand(-.5, .5) * dt;
      } else if (S.started && !pouring) S.dry += dt;
      if (S.fill >= 1) { S.fill = 1; finish(); }
    }
    S.drip = drip > 0;
    if (S.flow > .3 && Math.random() < dt * 16) bits.push({ k: 'steam', x: L.brew + rand(-30, 30) * s, y: L.floor - 240 * s, vx: rand(-8, 8), vy: rand(-46, -28), g: 0, life: 1.4, max: 1.4 });
    if (S.whistle > 0 && Math.random() < dt * 60) bits.push({ k: 'steam', x: S.kettle.x - 84 * L.ks, y: S.kettle.y - 78 * L.ks, vx: rand(-90, -40), vy: rand(-90, -50), g: 0, life: 1, max: 1 });
    if (ac && soundOn) { pourGain.setTargetAtTime(S.flow * .05, ac.currentTime, .05); grindGain.setTargetAtTime(S.phase === 'grind' ? S.spin * .22 : 0, ac.currentTime, .05); }

    for (const b of bits) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; if (b.k === 'splash' && b.y > L.floor) b.life = 0; }
    for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);

    // cups on the tray nudge and clink
    trayCups.forEach((c, i) => { c.vx += (slot(i) - c.x) * 60 * dt; c.vx *= 1 - 5 * dt; c.x += c.vx * dt; c.tilt *= 1 - 5 * dt; });
    for (let i = 1; i < trayCups.length; i++) { const a = trayCups[i - 1], b = trayCups[i], gap = 33 * L.s; if (b.x - a.x < gap) { const o = (gap - b.x + a.x) / 2; a.x -= o; b.x += o; const v = a.vx; a.vx = b.vx; b.vx = v; if (Math.abs(v) > 12) clink(.5); } }
  };
  const queue = [];

  /* ---------- drawing ---------- */
  const shape = (fill, stroke = INK, w = 3) => { if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); } };
  const rr = (x, y, w, h, r, f, st, lw) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); shape(f, st, lw); };
  const poly = (pts, f, st, lw) => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.closePath(); shape(f, st, lw); };
  const dot = (x, y, r, f, st = null, lw = 2) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); shape(f, st, lw); };
  const line = (pts, st = INK, w = 3) => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); shape(null, st, w); };
  const put = (x, y, k, r, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(k, k); fn(); ctx.restore(); };
  const word = (t, x, y, size, color, max, font = '"Quicksand"') => {
    ctx.font = `700 ${size}px ${font}, system-ui`; const w = ctx.measureText(t).width; if (max && w > max) ctx.font = `700 ${size * max / w}px ${font}, system-ui`;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y);
  };

  const icon = { // each about 40 units across, centred on 0,0
    investorsync: c => { for (let i = 0; i < 9; i++) dot((i % 3 - 1) * 14, (Math.floor(i / 3) - 1) * 14, i === 4 ? 7 : 4, i === 4 ? c : null, c, 2.5); },
    gopay: c => { for (let i = 0; i < 4; i++) rr((i % 2) * 19 - 18, Math.floor(i / 2) * 19 - 18, 16, 16, 4, i === 3 ? c : null, c, 2.5); },
    pipli: () => { ctx.beginPath(); ctx.arc(0, 0, 18, .5, 4.2); ctx.quadraticCurveTo(-6, 6, 15.8, 8.6); shape(YELLOW, null); dot(12, -10, 2.5, '#fff'); dot(3, -2, 1.8, '#fff'); },
    pause: c => { rr(-14, -17, 10, 34, 5, c, null); rr(4, -17, 10, 34, 5, YELLOW, c, 2.5); },
    invoice: c => { poly([[-14, -18], [14, -18], [14, 18], [7, 12], [0, 18], [-7, 12], [-14, 18]], YELLOW, c, 2.5); line([[-7, -9], [7, -9]], c, 2.5); line([[-7, -1], [4, -1]], c, 2.5); },
    grimlock: c => { ctx.beginPath(); ctx.arc(0, -4, 9, Math.PI, 0); shape(null, c, 4); rr(-15, -4, 30, 22, 5, c, null); dot(0, 7, 4, '#A8326A'); },
    jullay: c => { poly([[-20, 15], [-4, -14], [4, -1], [9, -7], [20, 15]], '#7FC59A', c, 2.5); poly([[-9.5, -4], [-4, -14], [2, -4], [-4, -1]], c, null); }
  };

  const drawBag = b => put(b.x, b.y, L.s, b.r, () => {
    ctx.beginPath(); ctx.arc(0, 5, 6, 0, TAU); shape(null, INK, 2.5);
    const h = b.empty ? 78 : 108;
    poly([[-37, 14], [37, 14], [42, 14 + h], [36, 18 + h], [-36, 18 + h], [-42, 14 + h]], b.p.bag);
    line([[-37.5, 27], [37.5, 27]], INK, 2);
    if (b.empty) { line([[-24, 52], [-6, 60], [18, 50]], INK, 2); word('empty', 0, 76, 14, b.p.fg); return; }
    ctx.save(); ctx.translate(0, 58); icon[b.p.id](b.p.fg); ctx.restore();
    word(b.p.name, 0, 101, 16, b.p.fg, 72);
    if (b.done) { ctx.save(); ctx.translate(35, 22); ctx.rotate(-.2); dot(0, 0, 14, PAPER, INK, 2.5); line([[-6, 0], [-1, 5], [7, -5]], INK, 3); ctx.restore(); }
  });

  const drawGrinder = () => {
    // beans sit behind the glass hopper
    for (const b of beans) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(L.s, L.s); ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 6, 0, 0, TAU); shape('#5A62E6', INK, 1.6); line([[-6, -1], [0, 1], [6, -1]], INK, 1.4); ctx.restore(); }
    put(L.grinder, L.floor, L.s, 0, () => {
    poly([[-64, -218], [64, -218], [18, -138], [-18, -138]], 'rgba(255,255,255,.28)'); line([[-68, -218], [68, -218]], INK, 6);
    line([[-44, -204], [-20, -160]], 'rgba(255,255,255,.8)', 4);
    poly([[48, -104], [84, -96], [84, -82], [48, -80]], STEEL);
    rr(-58, -138, 116, 132, 14, PERI); rr(-66, -12, 132, 12, 5, INK, null);
    dot(0, -66, 43, PAPER, INK, 3);
    if (S.phase === 'grind') { ctx.beginPath(); ctx.arc(0, -66, 50, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(S.grind)); shape(null, COFFEE, 7); }
    ctx.save(); ctx.translate(0, -66); ctx.rotate(S.wheel - .7); line([[0, 0], [31, 0]], INK, 9); dot(0, 0, 8, INK); dot(31, 0, 12, COFFEE, INK, 3); ctx.restore();
    });
  };

  const drawCup = (c, fill, p) => put(c.x, c.y, c.k, 0, () => {
    const id = p && p.id, top = -84, w = 42;
    ctx.beginPath(); ctx.arc(w + 4, -46, 17, -1.35, 1.35); shape(null, INK, 11); ctx.beginPath(); ctx.arc(w + 4, -46, 17, -1.4, 1.4); shape(null, '#E9EDFF', 5);
    const glass = () => { ctx.beginPath(); ctx.moveTo(-w, top); ctx.lineTo(-w + 4, -14); ctx.quadraticCurveTo(-w + 5, 0, -w + 20, 0); ctx.lineTo(w - 20, 0); ctx.quadraticCurveTo(w - 5, 0, w - 4, -14); ctx.lineTo(w, top); ctx.closePath(); };
    glass(); shape('rgba(255,255,255,.4)', null);
    if (fill > 0) {
      ctx.save(); glass(); ctx.clip(); const y = -4 - fill * 66, t = c.mode ? S.slosh * 60 : 0;
      ctx.beginPath(); ctx.moveTo(-60, y - t); ctx.quadraticCurveTo(-20, y - t * .2 - 3, 0, y); ctx.quadraticCurveTo(20, y + t * .2 + 3, 60, y + t); ctx.lineTo(60, 10); ctx.lineTo(-60, 10); ctx.closePath(); shape((p && p.liquid) || COFFEE, null);
      const deep = f => y + 8 + f * (-8 - y);
      if (id === 'pipli') for (let i = 0; i < 9; i++) dot(-30 + (i * 23) % 62, deep((i * .37) % 1), 1.6 + Math.sin(S.clock * 3 + i) * .9, i % 3 ? '#fff' : YELLOW);
      if (id === 'investorsync') for (let i = 0; i < 12; i++) dot(-29 + (i * 19) % 60, deep((i * .29) % 1), 3.4, YELLOW);
      if (id === 'gopay') for (let i = 0; i < 6; i++) rr(-28 + (i * 21) % 52, deep((i * .4) % .85) + Math.sin(S.clock * 2 + i) * 1.5, 10, 10, 3, i % 2 ? '#9EA4FF' : PAPER, null);
      if (id === 'grimlock') { ctx.font = '700 11px ui-monospace, Menlo, monospace'; ctx.fillStyle = YELLOW; ctx.textAlign = 'center'; for (let i = 0; i < 12; i++) ctx.fillText('x7#Q9z&K2f%R'[(i + Math.floor(S.clock * 3)) % 12], -27 + (i % 4) * 18, deep(.12 + Math.floor(i / 4) * .32)); }
      if (id === 'jullay') { ctx.save(); ctx.translate(0, -30); if (fill > .7) icon.jullay(INK); ctx.restore(); }
      ctx.restore();
      if (id === 'invoice' && fill > .8) { ctx.save(); ctx.translate(-8, y - 14); ctx.rotate(-.12); poly([[-13, -26], [13, -26], [13, 16], [-13, 16]], PAPER, INK, 2.4); line([[-7, -17], [7, -17]], INK, 2); line([[-7, -9], [3, -9]], INK, 2); ctx.restore(); }
      if (id === 'pause' && fill > .5) { rr(-11, -46, 7, 26, 3.5, YELLOW, null); rr(4, -46, 7, 26, 3.5, YELLOW, null); }
    }
    glass(); shape(null, INK, 3); line([[-w + 9, top + 14], [-w + 11, -24]], 'rgba(255,255,255,.75)', 4);
  });

  const drawBrewer = () => {
    put(L.brew, L.floor, L.s, 0, () => {
      rr(-88, -26, 176, 22, 7, STEEL); rr(-74, -5, 18, 6, 2, INK, null); rr(56, -5, 18, 6, 2, INK, null);
      rr(26, -21, 52, 13, 3, INK, null);
      word(S.scale ? 'oof' : S.phase === 'pour' || S.phase === 'serve' ? Math.round(S.fill * 250) + ' g' : '0 g', 52, -14, 11, YELLOW, 48);
      line([[-76, -26], [-76, -150], [-34, -150]], INK, 7); line([[34, -150], [-34, -150]], INK, 7);
    });
    if (S.cup.mode === 'brew') drawCup(S.cup, S.fill, S.bag && S.bag.p);
    const p = S.bag && S.bag.p, liquid = (p && p.liquid) || COFFEE;
    if (S.drip) {
      const x = L.brew, y0 = L.floor - 132 * L.s, y1 = L.floor - (30 + S.fill * 66) * L.s;
      if (p.id === 'grimlock') { ctx.font = `700 ${12 * L.s}px ui-monospace, Menlo, monospace`; ctx.fillStyle = INK; ctx.textAlign = 'center'; for (let i = 0; i < 5; i++) { const y = y0 + ((i / 5 + S.clock * 1.6) % 1) * (y1 - y0); ctx.fillText('A9$k#Z2x'[(i + Math.floor(S.clock * 9)) % 8], x, y); } }
      else line([[x, y0], [x + Math.sin(S.clock * 14), y1]], liquid, 4 * L.s);
    }
    put(L.brew, L.floor, L.s, 0, () => {
      const cone = () => { ctx.beginPath(); ctx.moveTo(-62, -232); ctx.lineTo(62, -232); ctx.lineTo(13, -140); ctx.lineTo(-13, -140); ctx.closePath(); };
      cone(); shape(PAPER, null);
      ctx.save(); cone(); ctx.clip();
      const has = S.phase === 'grind' ? S.grind : S.phase === 'pour' ? 1 : 0;
      if (has) { const y = -140 - 38 * has, bloom = S.phase === 'pour' ? Math.sin(S.clock * 5) * 2 * S.flow : 0; ctx.beginPath(); ctx.moveTo(-70, y); ctx.quadraticCurveTo(0, y - 12 - bloom, 70, y); ctx.lineTo(70, -130); ctx.lineTo(-70, -130); ctx.closePath(); shape('#232867', null); }
      if (S.bed > .02) {
        const y = -176 - S.bed * 52; ctx.beginPath(); ctx.moveTo(-70, y); for (let x = -70; x <= 70; x += 14) ctx.lineTo(x, y + Math.sin(S.clock * 9 + x * .11) * 2.4 * S.flow); ctx.lineTo(70, -170); ctx.lineTo(-70, -170); ctx.closePath(); shape(p && p.id === 'pipli' ? 'rgba(38,43,99,.85)' : 'rgba(90,98,230,.8)', null);
        for (let i = 0; i < 5; i++) dot(Math.cos(S.clock * 2.4 + i * 1.26) * 26, y + 4 + Math.sin(S.clock * 2.4 + i * 1.26) * 3, 3, 'rgba(255,240,220,.6)');
      }
      ctx.restore(); cone(); shape(null, INK, 3); line([[-68, -232], [68, -232]], INK, 5);
      for (const x of [-30, 0, 30]) line([[x, -224], [x * .45, -186]], 'rgba(35,40,103,.16)', 2);
    });
    if (S.flow > .15) {
      const s = L.s, q = L.ks, k = S.kettle, c = Math.cos(k.r), n = Math.sin(k.r), sx = k.x + (-84 * c + 80 * n) * q, sy = k.y + (-84 * n - 80 * c) * q;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 9 * s, sy + 8 * s, sx - 10 * s, L.floor - (180 + S.bed * 48) * s); shape(null, '#f4fbff', 8 * S.flow * s); ctx.strokeStyle = '#9EA4FF'; ctx.lineWidth = 3 * S.flow * s; ctx.stroke();
    }
  };

  const drawKettle = () => put(S.kettle.x, S.kettle.y, L.ks, S.kettle.r, () => {
    const shake = S.whistle > 0 ? Math.sin(S.clock * 60) * 1.6 : 0; ctx.translate(shake, 0);
    ctx.beginPath(); ctx.moveTo(-34, -22); ctx.bezierCurveTo(-74, -22, -48, -78, -84, -80); shape(null, INK, 13); ctx.beginPath(); ctx.moveTo(-34, -22); ctx.bezierCurveTo(-74, -22, -48, -78, -83, -80); shape(null, '#F6F7FF', 7);
    ctx.beginPath(); ctx.moveTo(26, -70); ctx.bezierCurveTo(78, -80, 78, -26, 60, -10); shape(null, INK, 10);
    poly([[-32, -74], [32, -74], [46, -2], [-46, -2]], '#F6F7FF'); poly([[14, -73], [32, -74], [46, -2], [24, -2]], DARK, null); poly([[-32, -74], [32, -74], [46, -2], [-46, -2]], null);
    rr(-34, -84, 68, 11, 5, STEEL); dot(0, -90, 7, INK); line([[-20, -62], [-28, -16]], '#fff', 5);
  });

  const drawTray = () => {
    const [a, b, y] = L.tray, s = L.s;
    if (!L.wide) { ctx.fillStyle = '#C9CDFF'; ctx.fillRect(0, y + 5, L.W, L.H); line([[0, y + 5], [L.W, y + 5]], INK, 3); }
    rr(a - 10, y - 5, b - a + 20, 10, 5, PERI);
    for (let i = trayCups.length; i < P.length; i++) { ctx.setLineDash([3, 5]); rr(slot(i) - 14 * s, y - 38 * s, 28 * s, 32 * s, 5, null, 'rgba(35,40,103,.35)', 1.6); ctx.setLineDash([]); }
    for (const c of trayCups) {
      ctx.save(); ctx.translate(c.x, y - 5); ctx.rotate(Math.sin(S.clock * 22) * c.tilt * .3); ctx.translate(-c.x, -(y - 5));
      if (c.special) { drawCup({ x: c.x, y: y - 5, k: .44 * s }, .9, { liquid: YELLOW }); for (let i = 0; i < 3; i++) dot(c.x + (i - 1) * 9 * s, y - 52 * s - ((S.clock * 14 + i * 7) % 20), 2 * s, YELLOW, INK, 1); }
      else drawCup({ x: c.x, y: y - 5, k: .4 * s }, .95, c.p);
      ctx.restore();
    }
    if (L.sign) { const { x, y: q } = L.sign; line([[x - 50, q - 190], [x - 50, q - 34]], INK, 2.5); line([[x + 50, q - 190], [x + 50, q - 34]], INK, 2.5); rr(x - 86, q - 36, 172, 84, 10, INK, null); word('Served', x, q - 12, 20, '#E9EDFF'); word(`${served} of ${P.length}`, x, q + 20, 32, YELLOW); }
  };

  const lampTransform = fn => { ctx.save(); ctx.translate(L.lamp.x, -20); ctx.rotate(S.swing); ctx.translate(0, L.lamp.y + 20); fn(); ctx.restore(); };
  const drawLamp = () => lampTransform(() => {
    const s = L.s; line([[0, -L.lamp.y - 60], [0, -20 * s]], INK, 3); dot(0, 16 * s, 13 * s, S.night > .5 ? '#fff3c0' : PAPER, INK, 2.5);
    ctx.beginPath(); ctx.moveTo(-46 * s, 14 * s); ctx.quadraticCurveTo(-40 * s, -28 * s, 0, -30 * s); ctx.quadraticCurveTo(40 * s, -28 * s, 46 * s, 14 * s); ctx.closePath(); shape(YELLOW);
    line([[30 * s, 14 * s], [30 * s, 50 * s]], INK, 2); dot(30 * s, 54 * s, 5 * s, PAPER, INK, 2.5);
  });

  const drawBits = () => { for (const b of bits) {
    if (b.k === 'ground') dot(b.x, b.y, 2.4 * L.s, '#232867');
    if (b.k === 'splash') dot(b.x, b.y, 4 * L.s, COFFEE);
    if (b.k === 'steam') { const k = 1 - b.life / b.max; ctx.globalAlpha = .6 * (1 - k); dot(b.x + Math.sin(S.clock * 3 + b.y * .05) * 6, b.y, (6 + k * 16) * L.s, '#fff'); ctx.globalAlpha = 1; }
  } };

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save(); ctx.scale(view, view); ctx.translate(ox, 0); ctx.lineJoin = ctx.lineCap = 'round';
    const n = S.night, mix = (a, b) => Math.round(a + (b - a) * n); // night wall lands on the page colour once shaded
    ctx.fillStyle = `rgb(${mix(233, 68)},${mix(237, 74)},${mix(255, 157)})`; ctx.fillRect(-ox, 0, L.W + 2 * ox, L.H);
    // bench top
    ctx.fillStyle = '#C9CDFF'; ctx.fillRect(-ox, L.floor, L.W + 2 * ox, L.H); ctx.fillStyle = '#F6F7FF'; ctx.fillRect(-ox, L.floor, L.W + 2 * ox, 12); line([[-ox - 5, L.floor], [L.W + ox + 5, L.floor]], INK, 3); line([[-ox - 5, L.floor + 13], [L.W + ox + 5, L.floor + 13]], INK, 2);
    for (const [a, b, y] of L.rails) { const x = L.wide ? -ox - 20 : a; rr(x, y - 5, b - x, 9, 4.5, DARK, INK, 2.5); }
    drawTray();
    drawBrewer();
    drawGrinder(); drawKettle(); drawLamp();
    for (const b of bags) if (b.mode === 'hang') drawBag(b);
    drawBits();
    for (const b of bags) if (b.mode !== 'hang') drawBag(b);
    if (S.night > .01) {
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#1f2a43'; ctx.globalAlpha = S.night * .5; ctx.fillRect(-ox, 0, L.W + 2 * ox, L.H);
      ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = S.night;
      lampTransform(() => { const g = ctx.createRadialGradient(0, 20, 10, 0, 20, L.wide ? 620 : 460); g.addColorStop(0, '#fff2b8'); g.addColorStop(1, 'rgba(255,242,184,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-30, 14); ctx.lineTo(-900, 700); ctx.lineTo(900, 700); ctx.lineTo(30, 14); ctx.fill(); });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (S.cup.mode === 'serve') drawCup(S.cup, S.fill, S.bag && S.bag.p);
    ctx.restore();
  };

  /* ---------- run ---------- */
  let last = 0, visible = true, raf = 0;
  const loop = now => {
    raf = 0; const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    if (!still.matches) { update(dt); draw(); } else if (dirty) { S.night = night ? 1 : 0; draw(); }
    dirty = false; if (visible) raf = requestAnimationFrame(loop);
  };
  const wake = () => { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  layout(); S.kettle = kettleRest(); Object.assign(S.cup, cupHome());
  if (still.matches) status('Pick a bag and I’ll pour it for you.');
  new ResizeObserver(() => layout()).observe(bench);
  addEventListener('resize', () => { if (L.wide) layout(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else { hush(); S.holding = false; } }).observe(canvas);
  document.fonts.load('700 16px "Quicksand"').then(() => { dirty = true; }).catch(() => {});
  still.addEventListener('change', () => { dirty = true; });
  if (!still.matches) bags.forEach((b, i) => setTimeout(() => { b.vr = 2.2; }, 200 + i * 90)); // hello
  wake();
})();
