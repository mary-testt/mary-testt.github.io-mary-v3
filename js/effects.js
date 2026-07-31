// ════════════════════════════════════════
//  SHARED HELPERS
// ════════════════════════════════════════
function supportsFinePointer() {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
const FX_CURSOR_OK = supportsFinePointer() && !prefersReducedMotion();

// ════════════════════════════════════════
//  MAGNETIC BUTTONS
// ════════════════════════════════════════
function initMagnetic(selector, opts = {}) {
  if (!FX_CURSOR_OK) return;
  const { maxPx = 8, strength = 0.35, lift = 1 } = opts;

  document.querySelectorAll(selector).forEach(el => {
    el.addEventListener('mousemove', e => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const x = Math.max(-maxPx, Math.min(maxPx, dx * strength));
      const y = Math.max(-maxPx, Math.min(maxPx, dy * strength));
      el.style.transition = 'none';
      el.style.transform = `translate(${x}px, ${y - lift}px)`;
    });
    el.addEventListener('mouseleave', () => {
      el.style.transition = 'transform .3s var(--ease)';
      el.style.transform = '';
      el.addEventListener('transitionend', () => { el.style.transition = ''; }, { once: true });
    });
  });
}

// ════════════════════════════════════════
//  CURSOR SPOTLIGHT
// ════════════════════════════════════════
// Tracked from one shared document-level listener (not per-element hover)
// so adjacent .spotlight sections (e.g. nav + hero) move as a single,
// unbroken light source instead of freezing independently at their
// last-seen position when the cursor crosses between them.
function initSpotlight(selector) {
  if (!FX_CURSOR_OK) return;
  const els = document.querySelectorAll(selector);
  if (!els.length) return;

  document.addEventListener('mousemove', e => {
    els.forEach(el => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      el.style.setProperty('--sx', x + '%');
      el.style.setProperty('--sy', y + '%');
    });
  }, { passive: true });
}

// ════════════════════════════════════════
//  LINE-BY-LINE TEXT REVEAL (on <br> boundaries)
// ════════════════════════════════════════
function initLineReveal(el, opts = {}) {
  if (!el || prefersReducedMotion()) return;
  const { trigger = 'load' } = opts;

  const lines = el.innerHTML.split(/<br\s*\/?>/i);
  el.innerHTML = lines
    .map(line => `<span class="tr-line"><span class="tr-line-inner">${line}</span></span>`)
    .join('');

  if (trigger === 'load') {
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('tr-on')));
  } else {
    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          el.classList.add('tr-on');
          obs.unobserve(el);
        }
      });
    }, { threshold: .3 });
    obs.observe(el);
  }
}

// ════════════════════════════════════════
//  DRAGGABLE LANYARD CARD
//  Vanilla pendulum-physics equivalent of reactbits' Lanyard component
//  (grab the card, fling it, it swings back and settles) — no WebGL/3D.
// ════════════════════════════════════════
function initLanyard(rootSelector) {
  const root   = document.querySelector(rootSelector);
  if (!root) return;
  const arm    = root.querySelector('.lanyard-arm');
  const card   = root.querySelector('.lanyard-card');
  const anchor = root.querySelector('.lanyard-anchor');
  if (!arm || !card || !anchor) return;

  const reduced = prefersReducedMotion();
  const MAX_ANGLE = 65 * Math.PI / 180;
  // Reduced motion: still a real restoring force (so it always returns to
  // hanging straight down), just heavily overdamped so it eases back with
  // no springy bounce/oscillation.
  const K       = reduced ? 8  : 10;
  const DAMPING = reduced ? 12 : 2.2;

  let angle    = 0;   // radians, 0 = hanging straight down
  let angVel   = 0;
  let dragging = false;
  let lastTime = 0;
  let rafId    = null;

  function anchorPoint() {
    const r = anchor.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function setAngle(a) {
    angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, a));
    arm.style.transform = `rotate(${angle}rad)`;
  }

  function pointerAngle(clientX, clientY) {
    const a = anchorPoint();
    return Math.atan2(clientX - a.x, clientY - a.y);
  }

  function step(t) {
    const dt = Math.min(0.032, (t - lastTime) / 1000 || 0.016);
    lastTime = t;
    if (!dragging) {
      const accel = -K * Math.sin(angle) - DAMPING * angVel;
      angVel += accel * dt;
      setAngle(angle + angVel * dt);
      if (Math.abs(angle) < 0.001 && Math.abs(angVel) < 0.001) {
        setAngle(0);
        rafId = null;
        return;
      }
    }
    rafId = requestAnimationFrame(step);
  }

  function ensureLoop() {
    if (rafId == null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }

  card.addEventListener('pointerdown', e => {
    dragging = true;
    card.classList.add('dragging');
    try { card.setPointerCapture(e.pointerId); } catch (err) {}
    lastTime = performance.now();
    ensureLoop();
  });

  card.addEventListener('pointermove', e => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(0.001, (now - lastTime) / 1000);
    const target = pointerAngle(e.clientX, e.clientY);
    angVel = (target - angle) / dt;
    setAngle(target);
    lastTime = now;
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    try { card.releasePointerCapture(e.pointerId); } catch (err) {}
    ensureLoop();
  }
  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);

  // Occasional gentle nudge so it doesn't look frozen when idle
  if (!reduced) {
    setInterval(() => {
      if (!dragging && rafId == null) {
        angVel += (Math.random() - 0.5) * 0.06;
        ensureLoop();
      }
    }, 6000);
  }
}

// ════════════════════════════════════════
//  SCROLL PROGRESS BAR
// ════════════════════════════════════════
function initScrollProgress() {
  const bar = document.getElementById('scrollProgress');
  if (!bar) return;

  function update() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

initScrollProgress();
