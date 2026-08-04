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
//  Vanilla verlet-rope physics equivalent of reactbits' Lanyard component
//  (grab the card, fling it, the strap flexes/whips and settles) — a
//  multi-segment rope drawn on a 2D canvas, no WebGL/Three.js needed.
// ════════════════════════════════════════
function initLanyard(rootSelector) {
  const root   = document.querySelector(rootSelector);
  if (!root) return;
  const anchor = root.querySelector('.lanyard-anchor');
  const canvas = root.querySelector('.lanyard-rope-canvas');
  const card   = root.querySelector('.lanyard-card');
  if (!anchor || !canvas || !card) return;
  const ctx = canvas.getContext('2d');

  const reduced = prefersReducedMotion();
  const SEGMENTS   = 9;                       // rope points (8 segments)
  const ROPE_LEN   = 128;                      // rest length, px
  const SEG_LEN    = ROPE_LEN / (SEGMENTS - 1);
  const GRAVITY    = 1600;                     // px/s²
  // Reduced motion: heavier damping so it bleeds energy fast and settles
  // with no springy whip, instead of a lively swing.
  const DAMPING    = reduced ? 0.82 : 0.92;
  const ITERATIONS = 8;                        // constraint relaxation passes
  const BEND_STRAIGHTEN = 0.1;                 // mild anti-tangle bias, 0 = pure chain
  const ROPE_WIDTH = 14;
  const MAX_DRAG_STEP = 46;                    // px/frame cap on injected drag velocity
  // The held point eases toward the pointer instead of snapping to it 1:1 —
  // a direct 1:1 follow made the card feel twitchy (tiny mouse jitter swings
  // a short ~16px lever arm into a big rotation) and let the slack rope
  // fold into a disordered shape that could poke up above the card.
  const DRAG_FOLLOW = reduced ? 0.5 : 0.28;
  const ANGLE_SMOOTH = reduced ? 0.6 : 0.25;
  let renderedAngle = 0;

  const rootStyles = getComputedStyle(document.documentElement);
  const ropeTop = (rootStyles.getPropertyValue('--red') || '#C70017').trim();
  const ropeBot = (rootStyles.getPropertyValue('--red-dark') || ropeTop).trim();

  let width = 0, height = 0, anchorX = 0, anchorY = 0;
  let points = [];
  let dragging = false;
  let dragOffset = { x: 0, y: 0 };
  const dragTarget = { x: 0, y: 0 };
  let rafId = null;
  let lastTime = 0;

  function measure() {
    const rect = root.getBoundingClientRect();
    width  = rect.width;
    height = rect.height;
    const ar = anchor.getBoundingClientRect();
    anchorX = ar.left + ar.width / 2 - rect.left;
    anchorY = ar.top + ar.height / 2 - rect.top;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width  = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resetPoints() {
    points = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const y = anchorY + SEG_LEN * i;
      points.push({ x: anchorX, y, px: anchorX, py: y });
    }
  }

  measure();
  resetPoints();

  function applyConstraints() {
    points[0].x = anchorX;
    points[0].y = anchorY;
    const lastIdx = points.length - 1;
    for (let iter = 0; iter < ITERATIONS; iter++) {
      for (let i = 0; i < lastIdx; i++) {
        const a = points[i], b = points[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        const diff = (dist - SEG_LEN) / dist;
        if (i === 0) {
          // anchor end is pinned — all of the correction goes to b
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else if (i === lastIdx - 1 && dragging) {
          // dragged end is pinned to the pointer — correction goes to a
          a.x += dx * diff;
          a.y += dy * diff;
        } else {
          a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
        }
      }

      // Anti-fold bias, interleaved with the distance constraints (not just
      // applied once after): without any bending stiffness, a chain that's
      // slack (endpoints closer than its own length — e.g. the card lifted
      // near the anchor) has countless valid zigzag/folded shapes and can
      // settle with a segment doubled back past the card. Nudging each
      // point toward its neighbors' midpoint every pass keeps it resolved
      // as one smooth curve instead.
      for (let i = 1; i < lastIdx; i++) {
        const prev = points[i - 1], cur = points[i], next = points[i + 1];
        const midX = (prev.x + next.x) / 2;
        const midY = (prev.y + next.y) / 2;
        cur.x += (midX - cur.x) * BEND_STRAIGHTEN;
        cur.y += (midY - cur.y) * BEND_STRAIGHTEN;
      }

      points[0].x = anchorX;
      points[0].y = anchorY;
    }
  }

  function isSettled() {
    const last = points[points.length - 1];
    const vx = last.x - last.px, vy = last.y - last.py;
    return Math.abs(last.x - anchorX) < 0.05 &&
           Math.abs(last.y - (anchorY + ROPE_LEN)) < 0.05 &&
           Math.abs(vx) < 0.02 && Math.abs(vy) < 0.02;
  }

  function updateCardTransform() {
    const last = points[points.length - 1];
    // The card's own tilt is read from anchor→card (not from the immediate
    // rope neighbor): when the card is lifted close to the anchor, the
    // slack rope drapes below it under gravity — correctly, for the rope —
    // but the card is a rigid clip, not loose fabric, so it shouldn't flip
    // to "face" whichever way the loose slack happens to sag.
    const rawAngle = Math.atan2(last.x - anchorX, last.y - anchorY); // 0 = hanging straight down
    let delta = rawAngle - renderedAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    renderedAngle += delta * ANGLE_SMOOTH;

    const halfW = (card.offsetWidth || 148) / 2;
    card.style.transform = `translate(${last.x - halfW}px, ${last.y}px) rotate(${renderedAngle}rad)`;
  }

  function drawRope() {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = ROPE_WIDTH;
    const grad = ctx.createLinearGradient(anchorX, anchorY, anchorX, anchorY + ROPE_LEN);
    grad.addColorStop(0, ropeTop);
    grad.addColorStop(1, ropeBot);
    ctx.strokeStyle = grad;
    ctx.shadowColor = 'rgba(0,0,0,.18)';
    ctx.shadowOffsetX = -2;
    ctx.shadowBlur = 4;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  }

  function step(t) {
    const dt = Math.min(0.032, (t - lastTime) / 1000 || 0.016);
    lastTime = t;

    const lastIdx = points.length - 1;
    if (dragging) {
      const last = points[lastIdx];
      const dx = (dragTarget.x - last.x) * DRAG_FOLLOW;
      const dy = (dragTarget.y - last.y) * DRAG_FOLLOW;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Cap how far the held point can move in one frame so a fast/instant
      // pointer move (a real flick, or a coalesced input jump) can't inject
      // a runaway velocity that flings the card off-screen on release.
      const scale = dist > MAX_DRAG_STEP ? MAX_DRAG_STEP / dist : 1;
      last.px = last.x; last.py = last.y;
      last.x += dx * scale;
      last.y += dy * scale;
    }

    const freeUntil = dragging ? lastIdx : points.length;
    for (let i = 1; i < freeUntil; i++) {
      const p = points[i];
      const vx = (p.x - p.px) * DAMPING;
      const vy = (p.y - p.py) * DAMPING;
      p.px = p.x; p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * dt * dt;
    }

    applyConstraints();
    drawRope();
    updateCardTransform();

    if (!dragging && isSettled()) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(step);
  }

  function ensureLoop() {
    if (rafId == null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(step);
    }
  }

  // Paint the resting pose immediately so nothing flashes unpositioned.
  drawRope();
  updateCardTransform();

  card.addEventListener('pointerdown', e => {
    dragging = true;
    card.classList.add('dragging');
    try { card.setPointerCapture(e.pointerId); } catch (err) {}
    const rect = root.getBoundingClientRect();
    const last = points[points.length - 1];
    dragOffset.x = (e.clientX - rect.left) - last.x;
    dragOffset.y = (e.clientY - rect.top) - last.y;
    dragTarget.x = last.x;
    dragTarget.y = last.y;
    ensureLoop();
  });

  card.addEventListener('pointermove', e => {
    if (!dragging) return;
    const rect = root.getBoundingClientRect();
    let tx = (e.clientX - rect.left) - dragOffset.x;
    let ty = (e.clientY - rect.top) - dragOffset.y;
    // Keep the target within the rope's actual reach — otherwise the chain
    // gets forced into a taut straight line beyond its real segment length,
    // and that stored stretch violently snaps back once released.
    const rdx = tx - anchorX, rdy = ty - anchorY;
    const reach = Math.sqrt(rdx * rdx + rdy * rdy);
    if (reach > ROPE_LEN) {
      const s = ROPE_LEN / reach;
      tx = anchorX + rdx * s;
      ty = anchorY + rdy * s;
    }
    dragTarget.x = tx;
    dragTarget.y = ty;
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

  window.addEventListener('resize', () => {
    measure();
    ensureLoop();
  });

  // Occasional gentle nudge so it doesn't look frozen when idle
  if (!reduced) {
    setInterval(() => {
      if (!dragging && rafId == null) {
        const last = points[points.length - 1];
        last.px += (Math.random() - 0.5) * 6;
        ensureLoop();
      }
    }, 6000);
  }
}

// ════════════════════════════════════════
//  PAGE LOADER — shown while navigating between HTML pages
// ════════════════════════════════════════
let pageLoaderEl = null;

function showPageLoader() {
  pageLoaderEl?.classList.add('show');
}
function hidePageLoader() {
  pageLoaderEl?.classList.remove('show');
}

function initPageLoader() {
  pageLoaderEl = document.createElement('div');
  pageLoaderEl.className = 'page-loader show';
  pageLoaderEl.innerHTML =
    '<div class="loader-container">' +
      '<div class="loader"></div>' +
      '<img src="img/logo.png" alt="Mary" class="loader-logo">' +
    '</div>';
  // Appended as a sibling of <body> (not inside it) so it isn't dragged down
  // by body's own opacity fade during the page-leaving/page-ready transition.
  document.documentElement.appendChild(pageLoaderEl);

  const shownAt = performance.now();
  const MIN_VISIBLE = 650; // keep it on screen long enough to actually read, even on an instant local load
  function settle() {
    const wait = Math.max(0, MIN_VISIBLE - (performance.now() - shownAt));
    setTimeout(hidePageLoader, wait);
  }
  if (document.readyState === 'complete') settle();
  else window.addEventListener('load', settle);
}

initPageLoader();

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
