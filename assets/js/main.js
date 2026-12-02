(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mod = (n, m) => ((n % m) + m) % m;

  // Intro: ends on its own after ~2.8s; the skip button, any click, key or scroll ends it sooner
  if (root.classList.contains('is-intro')) {
    const end = () => root.classList.remove('is-intro', 'intro-skip');
    const skip = () => {
      if (!root.classList.contains('is-intro') || root.classList.contains('intro-skip')) return;
      root.classList.add('intro-skip'); setTimeout(end, 480);
    };
    $('[data-intro-skip]').addEventListener('click', skip);
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => addEventListener(t, skip, { once: true, passive: true }));
    setTimeout(end, 2800);
  }

  // Optional sound: muted on every visit until switched on; short synthesised tones, no files
  const sound = (() => {
    const btn = $('[data-sound]'), label = $('[data-sound-label]');
    let on = false, ctx = null;
    const blip = (freq = 520, dur = .1, vol = .045) => {
      if (!on) return;
      try {
        ctx ||= new AudioContext();
        if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + .02);
      } catch {}
    };
    btn?.addEventListener('click', () => {
      on = !on;
      btn.setAttribute('aria-pressed', on); label.textContent = on ? 'Sound on' : 'Sound off';
      if (on) { blip(587); setTimeout(() => blip(880, .14), 90); }
    });
    return { blip };
  })();
  const NOTES = [523, 587, 659, 784, 880, 988, 1047, 1175];

  // Local time in Bengaluru
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const tick = () => $$('[data-clock]').forEach(t => { t.textContent = fmt.format(new Date()); });
  tick(); setInterval(tick, 20000);

  // Header hides while scrolling down, returns on scroll up
  const bar = $('[data-bar]');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    bar.classList.toggle('is-hidden', y > lastY && y > 240);
    lastY = y;
  }, { passive: true });

  // Status bar: current chapter number and name, plus the current nav link
  const navLinks = $$('.bar__nav a');
  const chNo = $('[data-chapter-no]'), chName = $('[data-chapter-name]');
  const chapterObs = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    chNo.textContent = e.target.dataset.chapter;
    chName.textContent = e.target.dataset.chapterTitle;
    navLinks.forEach(a => a.classList.toggle('is-current', a.hash === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section[data-chapter]').forEach(s => chapterObs.observe(s));

  // Menu (native dialog gives focus trap + Esc)
  const menu = $('[data-menu]');
  $('[data-menu-open]').addEventListener('click', () => { menu.showModal(); sound.blip(392, .16); });
  $('[data-menu-close]').addEventListener('click', () => menu.close());
  menu.addEventListener('click', e => { if (e.target === menu) menu.close(); }); // click on the dimmed backdrop
  $$('a', menu).forEach(a => a.addEventListener('click', () => menu.close()));

  // Reveal on scroll
  const revealObs = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); revealObs.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach(el => revealObs.observe(el));

  // Statement: wrap words so CSS can read them in one by one
  $$('[data-words]').forEach(p => {
    const text = p.textContent.trim();
    const words = text.split(/\s+/);
    const sr = document.createElement('span');
    sr.className = 'sr'; sr.textContent = text;
    p.replaceChildren(sr, ...words.flatMap((w, i) => {
      const s = document.createElement('span');
      s.className = 'w'; s.ariaHidden = 'true'; s.style.setProperty('--i', i); s.textContent = w;
      return [s, ' '];
    }));
    p.style.setProperty('--s', (40 / words.length) + '%');
  });

  // Journey: the last chapter whose top has passed 60% of the screen picks the scene on the pinned stage
  const scenes = $$('[data-scene]');
  const triggers = $$('[data-scene-for]');
  let sceneRaf = 0;
  const pickScene = () => {
    sceneRaf = 0;
    let current = triggers[0];
    for (const t of triggers) if (t.getBoundingClientRect().top < innerHeight * .6) current = t;
    scenes.forEach(s => s.classList.toggle('is-active', s.dataset.scene === current.dataset.sceneFor));
  };
  addEventListener('scroll', () => { if (!sceneRaf) sceneRaf = requestAnimationFrame(pickScene); }, { passive: true });
  pickScene();

  // Work index filter
  const filters = $$('[data-filter]');
  const setFilter = kind => {
    filters.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === kind));
    $$('.project[data-kind]').forEach(p => { p.hidden = kind !== 'all' && p.dataset.kind !== kind; });
    $$('[data-group]').forEach(g => { g.hidden = !$$('.project[data-kind]', g).some(p => !p.hidden); });
  };
  filters.forEach(btn => btn.addEventListener('click', () => { setFilter(btn.dataset.filter); sound.blip(659, .07); }));

  // Project rows open and close
  $$('button.project__row').forEach(btn => {
    const body = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open);
      body.classList.toggle('is-open', open);
      body.inert = !open;
    });
  });
  const openProject = id => {
    const btn = $(`button[aria-controls="${id}"]`);
    if (!btn) return;
    if (btn.closest('.project').hidden) setFilter('all');
    if (btn.getAttribute('aria-expanded') !== 'true') btn.click();
    btn.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    btn.focus({ preventScroll: true });
  };

  // Orbit: selected work on a turning cylinder (desktop) or a flat swipe deck (phone).
  // One rAF loop, running only while the orbit is on screen and the tab is visible.
  const orbit = $('[data-orbit]');
  if (orbit) {
    const stage = $('[data-orbit-stage]', orbit);
    const ring = $('.orbit__ring', orbit);
    const cards = $$('.orbit__card', orbit);
    const N = cards.length, STEP = 360 / N;
    const ui = { no: $('[data-orbit-no]', orbit), kind: $('[data-orbit-kind]', orbit), title: $('[data-orbit-title]', orbit), text: $('[data-orbit-text]', orbit), open: $('[data-orbit-open]', orbit), live: $('[data-orbit-live]', orbit) };
    const flatMQ = matchMedia('(max-width: 760px)');
    let angle = 0, target = 0, active = -1, tilt = 0, tiltTarget = 0;
    let dragging = false, startX = 0, startAngle = 0, moved = 0, downCard = null;
    let idleUntil = 0, nextStep = 0, last = performance.now(), raf = 0, running = false, R = 0;

    const measure = () => { R = (cards[0].offsetWidth / 2) / Math.tan(Math.PI / N) + 30; };
    const setActive = (i, announce) => {
      active = i;
      const c = cards[i].dataset;
      cards.forEach((el, k) => el.classList.toggle('is-active', k === i));
      ui.no.textContent = String(i + 1).padStart(2, '0');
      ui.kind.textContent = c.kind; ui.title.textContent = c.title; ui.text.textContent = c.text;
      ui.open.setAttribute('href', '#' + c.target);
      orbit.classList.remove('is-swapping'); void orbit.offsetWidth; orbit.classList.add('is-swapping');
      if (announce) { ui.live.textContent = `Project ${i + 1} of ${N}: ${c.title}`; sound.blip(NOTES[i % NOTES.length], .09); }
    };
    const render = () => {
      const flat = flatMQ.matches;
      cards.forEach((c, i) => {
        if (flat) {
          const d = mod(i + angle / STEP + N / 2, N) - N / 2, a = Math.abs(d);
          c.style.transform = `translateX(${d * 76}%) scale(${1 - Math.min(a, 2) * .12})`;
          c.style.opacity = a > 2.2 ? 0 : 1 - a * .3;
          c.style.zIndex = 10 - Math.round(a);
        } else {
          const t = i * STEP + angle, facing = Math.cos(t * Math.PI / 180);
          c.style.transform = `translateZ(${-R}px) rotateY(${t}deg) translateZ(${R}px)`;
          c.style.opacity = facing < -.15 ? 0 : .3 + .7 * Math.max(facing, 0);
          c.style.zIndex = '';
        }
      });
      ring.style.transform = flat ? '' : `rotateX(${tilt}deg)`;
      const front = mod(Math.round(-angle / STEP), N);
      if (front !== active) setActive(front, false);
    };
    const select = (i, announce = true) => {
      const desired = -i * STEP;
      target = desired + Math.round((angle - desired) / 360) * 360;
      idleUntil = performance.now() + 6000;
      if (reduceMotion) angle = target;
      setActive(mod(i, N), announce);
      if (!running) render();
    };
    const loop = now => {
      raf = 0;
      const dt = Math.min(now - last, 64) / 1000; last = now;
      if (!dragging && !reduceMotion && now > idleUntil) {
        if (!flatMQ.matches) target -= 4.5 * dt;                         // slow continuous turn
        else if (now > nextStep) { target = Math.round(target / STEP) * STEP - STEP; nextStep = now + 4500; }
      }
      if (!dragging) angle += (target - angle) * (reduceMotion ? 1 : Math.min(1, dt * 5));
      tilt += (tiltTarget - tilt) * Math.min(1, dt * 5);
      render();
      if (running) raf = requestAnimationFrame(loop);
    };
    const setRunning = on => {
      running = on;
      if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    new IntersectionObserver(([e]) => setRunning(e.isIntersecting && !document.hidden)).observe(orbit);
    document.addEventListener('visibilitychange', () => setRunning(!document.hidden && orbit.getBoundingClientRect().bottom > 0 && orbit.getBoundingClientRect().top < innerHeight));
    addEventListener('resize', () => { measure(); render(); });
    flatMQ.addEventListener('change', () => { measure(); render(); });

    stage.addEventListener('pointerdown', e => {
      dragging = true; moved = 0; startX = e.clientX; startAngle = angle;
      downCard = e.target.closest('.orbit__card');
      stage.setPointerCapture(e.pointerId); stage.classList.add('is-dragging');
    });
    stage.addEventListener('pointermove', e => {
      if (dragging) {
        const dx = e.clientX - startX; moved = Math.max(moved, Math.abs(dx));
        angle = target = startAngle + dx * (flatMQ.matches ? STEP / cards[0].offsetWidth : .22);
        if (!running) render();
      } else if (e.pointerType === 'mouse') {
        const r = stage.getBoundingClientRect();
        tiltTarget = ((e.clientY - r.top) / r.height - .5) * -9;
        idleUntil = performance.now() + 1200;
      }
    });
    const release = () => {
      if (!dragging) return;
      dragging = false; stage.classList.remove('is-dragging');
      if (moved < 6 && downCard) {
        const i = cards.indexOf(downCard);
        if (i === active) openProject(downCard.dataset.target); else select(i);
      } else {
        target = Math.round(angle / STEP) * STEP;
        idleUntil = performance.now() + 4000;
        setActive(mod(Math.round(-target / STEP), N), true);
      }
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('pointerleave', () => { tiltTarget = 0; });

    $('[data-orbit-prev]', orbit).addEventListener('click', () => select(active - 1));
    $('[data-orbit-next]', orbit).addEventListener('click', () => select(active + 1));
    orbit.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); select(active - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); select(active + 1); }
    });
    ui.open.addEventListener('click', e => { e.preventDefault(); openProject(cards[active].dataset.target); });

    measure(); render();
  }

  // Image preview that follows the cursor over project rows (mouse only)
  const peek = $('[data-peek]');
  if (peek && !reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const img = $('img', peek);
    let x = 0, y = 0, raf = 0;
    const place = () => {
      const w = peek.offsetWidth;
      const px = x + 28 + w > innerWidth ? x - 28 - w : x + 28; // flip left near the edge
      peek.style.transform = `translate3d(${px}px, ${y - 120}px, 0)`; raf = 0;
    };
    $$('.project[data-img]').forEach(p => {
      const row = $('.project__row', p);
      row.addEventListener('mouseenter', () => {
        if (row.getAttribute('aria-expanded') === 'true') return;
        img.src = p.dataset.img; peek.classList.add('is-on');
      });
      row.addEventListener('mouseleave', () => peek.classList.remove('is-on'));
      row.addEventListener('click', () => peek.classList.remove('is-on'));
    });
    addEventListener('mousemove', e => { x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(place); }, { passive: true });
  }

  // Continuous CSS loops run only while on screen, and everything pauses when the tab is hidden
  const loopObs = new IntersectionObserver(entries => entries.forEach(e => e.target.classList.toggle('is-running', e.isIntersecting)), { rootMargin: '100px 0px' });
  $$('[data-loop]').forEach(el => loopObs.observe(el));
  document.addEventListener('visibilitychange', () => root.classList.toggle('is-paused', document.hidden));

  // Copy email
  const copyBtn = $('[data-copy]');
  const copyStatus = $('[data-copy-status]');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copyBtn.dataset.copy);
      copyBtn.textContent = 'Copied'; copyStatus.textContent = 'Email address copied';
    } catch {
      copyBtn.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { copyBtn.textContent = 'Copy address'; copyStatus.textContent = ''; }, 2200);
  });

  // Contact form → Formspree (same endpoint as the previous site)
  const form = $('[data-form]');
  const status = $('[data-form-status]');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    const data = new FormData(form);
    const payload = Object.fromEntries(data);
    payload.topic = data.getAll('topic').join(', ');
    btn.disabled = true; status.textContent = 'Sending…';
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(res.status);
      form.reset();
      status.textContent = 'Sent. Thank you, I will reply by email.';
    } catch {
      status.textContent = 'That did not go through. Please email gowrishhb5@gmail.com instead.';
    } finally {
      btn.disabled = false;
    }
  });
})();
