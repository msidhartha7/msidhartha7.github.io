/* Small working toys, one per project. Each mounts into any element with
   data-toy, so the menu and the bench cards share the same code. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  };
  const svg = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  // Press and hold with a pointer, Space or Enter.
  const holdable = (btn, down, up) => {
    let on = false;
    const start = e => { if (on) return; on = true; btn.classList.add('on'); down(e); };
    const stop = () => { if (!on) return; on = false; btn.classList.remove('on'); up(); };
    btn.addEventListener('pointerdown', e => {
      if (e.button) return;
      try { btn.setPointerCapture(e.pointerId); } catch {}
      start(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(t => btn.addEventListener(t, stop));
    btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(e); } });
    btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stop(); } });
    btn.addEventListener('contextmenu', e => e.preventDefault());
    return stop;
  };

  // The splitwise-js-map idea: match the biggest debtor with the biggest creditor.
  const settle = people => { // [{name, paid}] in whole cents
    const total = people.reduce((s, p) => s + p.paid, 0);
    const base = Math.floor(total / people.length);
    const extra = total - base * people.length;
    const bal = people.map((p, i) => ({ name: p.name, v: p.paid - base - (i < extra ? 1 : 0) }));
    const moves = [];
    for (;;) {
      bal.sort((a, b) => a.v - b.v);
      const from = bal[0], to = bal[bal.length - 1];
      if (!from.v || !to.v) break;
      const amount = Math.min(-from.v, to.v);
      from.v += amount; to.v -= amount;
      moves.push({ from: from.name, to: to.name, amount });
    }
    return moves;
  };

  const parseQuote = text => text.split('\n').map(line => {
    const m = line.trim().match(/^(.*?)[\s$:=-]*(\d+(?:\.\d{1,2})?)$/);
    return m && m[1].trim() ? { what: m[1].trim(), cents: Math.round(+m[2] * 100) } : null;
  }).filter(Boolean);

  const money = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });

  const toys = {
    investors(root) {
      const stages = ['Pre-seed', 'Seed', 'Series A'], sectors = ['Fintech', 'Health', 'AI', 'Climate'];
      const id = ++uid, pick = { stage: 1, sector: 2 };
      const chips = (legend, key, list) => {
        const f = el('fieldset', { className: 'chips' }, el('legend', { textContent: legend }));
        list.forEach((t, i) => {
          const r = el('input', { type: 'radio', name: key + id, checked: i === pick[key] });
          r.addEventListener('change', () => { pick[key] = i; sift(); });
          f.append(el('label', {}, r, el('span', { textContent: t })));
        });
        return f;
      };
      const W = 520, H = 360, art = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sieve', 'aria-hidden': 'true' });
      art.append(svg('path', { d: `M30 208 H${W - 30}`, class: 'mesh' }));
      const dots = Array.from({ length: 221 }, (_, i) => {
        const c = svg('circle', { r: 6.5 });
        art.append(c);
        return { c, x: 24 + (i % 26) * 19 + (Math.random() - .5) * 5, y: 26 + Math.floor(i / 26) * 19 + (Math.random() - .5) * 5,
          stage: Math.floor(Math.random() * 3), sector: Math.floor(Math.random() * 4) };
      });
      const count = el('p', { className: 'count', role: 'status' });
      const sift = () => {
        const hit = dots.filter(d => d.stage === pick.stage && d.sector === pick.sector);
        dots.forEach(d => { d.c.classList.remove('in'); d.c.style.transform = `translate(${d.x}px,${d.y}px)`; });
        const row = 13;
        hit.forEach((d, i) => {
          const r = Math.floor(i / row), inRow = Math.min(row, hit.length - r * row);
          d.c.classList.add('in');
          d.c.style.transitionDelay = (i * 18) + 'ms, 0s';
          d.c.style.transform = `translate(${W / 2 + (i % row - (inRow - 1) / 2) * 20}px,${H - 18 - r * 19}px)`;
        });
        dots.filter(d => !hit.includes(d)).forEach(d => { d.c.style.transitionDelay = '0s'; });
        count.textContent = `${stages[pick.stage]}, ${sectors[pick.sector]}: ${hit.length} dots fall through. Those are the ones worth writing to.`;
      };
      root.append(el('div', { className: 'panel' }, chips('Your round', 'stage', stages), chips('Your sector', 'sector', sectors), art, count,
        el('p', { className: 'fine', textContent: 'An illustration, not live data. Each dot stands for 1,000 investor profiles.' })));
      sift();
    },

    miniapps(root) {
      const apps = [
        ['Parking', 'Pay for your spot without leaving the wallet.'],
        ['Google Play', 'Top up and buy apps with your balance.'],
        ['Transport', 'Get a ticket, get moving.'],
        ['Your shop', 'Any merchant can move in here.']
      ];
      const phone = el('div', { className: 'phone' }), grid = el('div', { className: 'grid' });
      apps.forEach(([name, text]) => {
        const b = el('button', { type: 'button', textContent: name });
        b.addEventListener('click', () => {
          const close = el('button', { type: 'button', textContent: 'Close mini app' });
          const mini = el('div', { className: 'mini' }, el('b', { textContent: name }), el('span', { textContent: text + ' It runs in its own box, so it can’t poke around in the app that holds it.' }), close);
          close.addEventListener('click', () => { mini.remove(); grid.inert = false; b.focus(); });
          grid.inert = true;
          phone.append(mini); close.focus({ preventScroll: true });
        });
        grid.append(b);
      });
      phone.append(el('p', { textContent: 'An app full of apps' }), grid);
      root.append(phone);
    },

    story(root) {
      const id = 'story' + ++uid;
      const tales = [' and the Moonlit Fox', ', Nani & the Glowing Mushroom', ' and the Dog Who Spoke Tomato', ' and the Very Late Moon'];
      let n = 0;
      const input = el('input', { type: 'text', id, maxLength: 24, placeholder: 'Maya', autocomplete: 'off' });
      const who = el('em'), rest = el('span');
      const draw = () => { who.textContent = input.value.trim() || 'Maya'; rest.textContent = tales[n]; };
      const next = el('button', { type: 'button', className: 'btn do', textContent: 'Another story' });
      input.addEventListener('input', draw);
      next.addEventListener('click', () => { n = (n + 1) % tales.length; draw(); });
      root.append(el('div', { className: 'story', 'data-theme': 'night' }, el('p', { className: 'title' }, who, rest),
        el('label', { htmlFor: id, textContent: 'Who is going to bed?' }), input, next,
        el('p', { className: 'fine', textContent: 'Sample titles. The name stays on this page.' })));
      draw();
    },

    pause(root) {
      const W = 520, H = 170, LEN = 5200;
      const art = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'voice', 'aria-hidden': 'true' });
      const path = svg('path', { d: `M20 ${H / 2} H${W - 20}` }); art.append(path);
      const say = el('p', { className: 'count', role: 'status', textContent: 'Start talking, then hold to pause.' });
      const start = el('button', { type: 'button', className: 'btn do', textContent: 'Start talking' });
      const hold = el('button', { type: 'button', className: 'btn do hold', textContent: 'Hold to pause', hidden: true });
      let quiet = false, raf;
      holdable(hold, () => quiet = true, () => quiet = false);
      start.addEventListener('click', () => {
        art.querySelectorAll('circle').forEach(c => c.remove());
        start.hidden = true; hold.hidden = false; hold.focus({ preventScroll: true });
        say.textContent = 'You’re on. Give them a breath.';
        let t0 = performance.now(), last = t0, d = '', pen = false, pauses = 0, wasQuiet = false, talk = 0, lastDot = -99;
        const step = now => {
          if (!root.isConnected) return cancelAnimationFrame(raf);
          const k = Math.min(1, (now - t0) / LEN), x = 20 + k * (W - 40), dt = Math.min(50, now - last); last = now;
          if (quiet) {
            pen = false; talk = 0;
            if (!wasQuiet && k > .04) pauses++;
            if (x - lastDot > 17) { art.append(svg('circle', { cx: x, cy: H / 2, r: 5 })); lastDot = x; }
          } else {
            talk += dt;
            const lift = Math.sin(Math.min(1, talk / 900) * Math.PI) * 34;
            const y = H / 2 - lift + Math.sin(now / 38) * 16 * Math.abs(Math.sin(now / 140));
            d += (pen ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); pen = true;
            path.setAttribute('d', d);
          }
          wasQuiet = quiet;
          if (k < 1) raf = requestAnimationFrame(step);
          else {
            hold.hidden = true; start.hidden = false; start.textContent = 'Go again'; start.focus({ preventScroll: true });
            say.textContent = pauses === 0 ? 'One long stream, no room to breathe. The app calls that level 1, Speedrun.'
              : pauses < 5 ? `${pauses} ${pauses === 1 ? 'pause' : 'pauses'}. That’s phrasing. People can follow you now.`
              : `${pauses} pauses. Very dramatic.`;
          }
        };
        raf = requestAnimationFrame(step);
      });
      root.append(el('div', { className: 'panel' }, art, say, start, hold,
        el('p', { className: 'fine', textContent: 'Just a drawing. Your microphone stays off.' })));
    },

    invoice(root) {
      const id = 'quote' + ++uid;
      const note = el('textarea', { id, rows: 4, className: 'scrawl', value: 'logo design 400\n2 extra rounds 120\ncoffee, a lot of it 35' });
      const snap = el('button', { type: 'button', className: 'btn do', textContent: 'Snap it' });
      const out = el('div', { role: 'status' });
      snap.addEventListener('click', () => {
        const rows = parseQuote(note.value);
        if (!rows.length) return out.replaceChildren(el('p', { className: 'fine', textContent: 'Write one job per line, with the price at the end. Like: logo design 400' }));
        const table = el('table');
        const add = (a, b) => table.append(el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })));
        rows.forEach(r => add(r.what[0].toUpperCase() + r.what.slice(1), money(r.cents)));
        add('Total due', money(rows.reduce((s, r) => s + r.cents, 0)));
        out.replaceChildren(el('div', { className: 'bill' }, table));
      });
      root.append(el('div', { className: 'panel' }, el('label', { htmlFor: id, textContent: 'Your scribbled quote' }), note, snap, out,
        el('p', { className: 'fine', textContent: 'The real app reads a photo. This one reads your typing.' })));
    },

    lock(root) {
      const id = 'msg' + ++uid;
      const input = el('input', { type: 'text', id, maxLength: 80, value: 'the good beans are behind the oats', autocomplete: 'off' });
      const out = el('p', { className: 'cipher', 'data-theme': 'night', role: 'status', textContent: 'Lock it to see what a snoop would see.' });
      const btn = el('button', { type: 'button', className: 'btn do', textContent: 'Lock it' });
      let sealed = null;
      const reset = () => { sealed = null; btn.textContent = 'Lock it'; };
      input.addEventListener('input', () => { reset(); out.classList.remove('open'); out.textContent = 'Lock it to see what a snoop would see.'; });
      btn.addEventListener('click', async () => {
        try {
          if (!sealed) {
            const text = input.value;
            const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
            if (input.value !== text) return;
            sealed = { key, iv, data };
            out.classList.remove('open');
            out.textContent = btoa(String.fromCharCode(...new Uint8Array(data)));
            btn.textContent = 'Unlock it';
          } else {
            const { key, iv, data } = sealed;
            const plain = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data));
            out.classList.add('open'); out.textContent = plain; reset();
          }
        } catch { out.textContent = 'This browser won’t encrypt here. It needs a secure (https) page.'; }
      });
      root.append(el('div', { className: 'panel' }, el('label', { htmlFor: id, textContent: 'Your secret' }), input, btn, out,
        el('p', { className: 'fine', textContent: 'Really encrypted, in your browser, with AES-256-GCM. Grimlock uses the same cipher; this demo isn’t Grimlock itself.' })));
    },

    split(root) {
      const people = [['Asha', 90], ['Ben', 0], ['Chitra', 30], ['Dev', 0]], id = ++uid;
      const list = el('ul', { className: 'settle', role: 'status' }), grid = el('div', { className: 'people' });
      const inputs = people.map(([name, v], i) => {
        const inp = el('input', { type: 'number', id: `pay${id}-${i}`, min: 0, max: 99999, step: 'any', value: v, inputMode: 'decimal' });
        inp.addEventListener('input', draw);
        grid.append(el('div', {}, el('label', { htmlFor: inp.id, textContent: name + ' paid' }), inp));
        return inp;
      });
      function draw() {
        const moves = settle(people.map(([name], i) => ({ name, paid: Math.round(Math.min(99999, Math.max(0, +inputs[i].value || 0)) * 100) })));
        list.replaceChildren(...(moves.length ? moves.map(m => el('li', { textContent: `${m.from} pays ${m.to} ${money(m.amount)}` })) : [el('li', { textContent: 'All square. Nobody owes anybody.' })]));
      }
      root.append(el('div', { className: 'panel' }, el('p', { className: 'lead', textContent: 'Who paid for the coffee?' }), grid, list));
      draw();
    }
  };

  const mount = scope => scope.querySelectorAll('[data-toy]').forEach(n => { n.replaceChildren(); toys[n.dataset.toy](n); });
  window.Toys = { mount, holdable, settle, parseQuote };
  mount(document);
})();
