// ════════════════════════════════════════
//  LANGUAGE — persists across pages
// ════════════════════════════════════════
const LANG_KEY = 'mary-lang';

function applyLang(l) {
  document.body.classList.remove('lang-es', 'lang-en');
  document.body.classList.add('lang-' + l);
  document.getElementById('btnEs')?.classList.toggle('act', l === 'es');
  document.getElementById('btnEn')?.classList.toggle('act', l === 'en');
}

function setLang(l) {
  localStorage.setItem(LANG_KEY, l);
  applyLang(l);
}

// Read on load — URL param takes priority, then localStorage, then 'es'
(function () {
  const param  = new URLSearchParams(location.search).get('lang');
  const stored = localStorage.getItem(LANG_KEY);
  applyLang(param || stored || 'es');
  // If URL had a param, clean it without reload so bookmarks are clean
  if (param) {
    const clean = location.pathname + location.hash;
    history.replaceState(null, '', clean);
  }
})();

document.getElementById('btnEs')?.addEventListener('click', () => setLang('es'));
document.getElementById('btnEn')?.addEventListener('click', () => setLang('en'));

// ════════════════════════════════════════
//  PAGE TRANSITIONS
// ════════════════════════════════════════
function navigate(href) {
  document.body.classList.add('page-leaving');
  setTimeout(() => { location.href = href; }, 320);
}

// Fade in on load
requestAnimationFrame(() => document.body.classList.add('page-ready'));

// Intercept internal .html links — language param + page transition
document.addEventListener('click', function (e) {
  const a = e.target.closest('a[href]');
  if (!a) return;

  const href = a.getAttribute('href');
  if (!href || href.startsWith('http') || href.startsWith('//') || href.startsWith('mailto')) return;
  if (!href.includes('.html')) return;

  e.preventDefault();
  const lang = localStorage.getItem(LANG_KEY) || 'es';
  let dest = href;
  if (lang !== 'es') {
    const [base, hash] = href.split('#');
    const sep = base.includes('?') ? '&' : '?';
    dest = base + sep + 'lang=' + lang + (hash ? '#' + hash : '');
  }
  navigate(dest);
});

// ════════════════════════════════════════
//  MENU
// ════════════════════════════════════════
const menuBtn = document.getElementById('menuBtn');
const menuOv  = document.getElementById('menuOv');
const navEl   = document.getElementById('nav');

function openMenu()  {
  menuBtn.classList.add('open');
  menuOv.classList.add('open');
  document.body.classList.add('menu-open');
  navEl.classList.add('menu-open-state');
}
function closeMenu() {
  menuBtn.classList.remove('open');
  menuOv.classList.remove('open');
  document.body.classList.remove('menu-open');
  navEl.classList.remove('menu-open-state');
}

menuBtn.addEventListener('click', () =>
  menuOv.classList.contains('open') ? closeMenu() : openMenu()
);
document.querySelectorAll('.cl').forEach(l => l.addEventListener('click', closeMenu));
document.addEventListener('keydown', e => e.key === 'Escape' && closeMenu());

// ════════════════════════════════════════
//  NAV — solid on scroll
// ════════════════════════════════════════
window.addEventListener('scroll', () => {
  navEl.classList.toggle('solid',
    window.scrollY > 60 && !menuOv.classList.contains('open')
  );
});

// ════════════════════════════════════════
//  REVEAL on scroll
// ════════════════════════════════════════
const obs = new IntersectionObserver(
  entries => entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('on'); }),
  { threshold: .08, rootMargin: '0px 0px -40px 0px' }
);
document.querySelectorAll('.rv').forEach(el => obs.observe(el));

// ════════════════════════════════════════
//  ASSET CAROUSEL
// ════════════════════════════════════════
(function () {
  const track   = document.getElementById('carouselTrack');
  const btnPrev = document.getElementById('carouselPrev');
  const btnNext = document.getElementById('carouselNext');
  if (!track || !btnPrev || !btnNext) return;

  const cards = track.querySelectorAll('.ac-card');
  const GAP   = 16;
  let current = 0;

  function cardWidth()    { return cards[0].getBoundingClientRect().width + GAP; }
  function visibleCount() { return Math.floor(track.parentElement.clientWidth / cardWidth()); }
  function maxIndex()     { return Math.max(0, cards.length - visibleCount()); }

  function go(idx) {
    current = Math.max(0, Math.min(idx, maxIndex()));
    track.style.transform = `translateX(-${current * cardWidth()}px)`;
    btnPrev.disabled = current === 0;
    btnNext.disabled = current >= maxIndex();
  }

  btnPrev.addEventListener('click', () => go(current - 1));
  btnNext.addEventListener('click', () => go(current + 1));

  // ── Drag / swipe ──
  let startX     = 0;
  let dragDelta  = 0;
  let isDragging = false;
  let didDrag    = false;       // true if mouse moved enough to count as a drag
  let baseTranslate = 0;

  function currentTranslate() { return -(current * cardWidth()); }

  function onDragStart(x) {
    isDragging    = true;
    didDrag       = false;
    startX        = x;
    dragDelta     = 0;
    baseTranslate = currentTranslate();
    track.style.transition = 'none';
    track.style.cursor     = 'grabbing';
  }
  function onDragMove(x) {
    if (!isDragging) return;
    dragDelta = x - startX;
    if (Math.abs(dragDelta) > 6) didDrag = true;   // threshold to count as real drag
    track.style.transform = `translateX(${baseTranslate + dragDelta}px)`;
  }
  function onDragEnd() {
    if (!isDragging) return;
    isDragging             = false;
    track.style.transition = '';
    track.style.cursor     = '';
    const threshold = cardWidth() * 0.25;
    if      (dragDelta < -threshold) go(current + 1);
    else if (dragDelta >  threshold) go(current - 1);
    else go(current);
  }

  // Block click on cards if the user actually dragged
  track.addEventListener('click', e => {
    if (didDrag) {
      e.preventDefault();
      e.stopPropagation();
      didDrag = false;
    }
  }, true);   // capture phase — runs before the link's own click handler

  // Mouse events
  track.addEventListener('mousedown', e => { e.preventDefault(); onDragStart(e.clientX); });
  document.addEventListener('mousemove', e => onDragMove(e.clientX));
  document.addEventListener('mouseup',   () => onDragEnd());

  // Touch events
  track.addEventListener('touchstart', e => { onDragStart(e.touches[0].clientX); },  { passive: true });
  track.addEventListener('touchmove',  e => { onDragMove(e.touches[0].clientX); },   { passive: true });
  track.addEventListener('touchend',   () => { onDragEnd(); });

  go(0);
  window.addEventListener('resize', () => go(Math.min(current, maxIndex())));
})();


// ════════════════════════════════════════
//  3D CARD TILT
// ════════════════════════════════════════
(function () {
  const TILT_SEL = '.ac-card, .attr-card, .foundation-card, .empaque-card';
  const MAX_DEG  = 6;   // max rotation degrees — subtle for editorial feel

  document.querySelectorAll(TILT_SEL).forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left)  / r.width  - 0.5;  // -0.5 → 0.5
      const y = (e.clientY - r.top)   / r.height - 0.5;
      card.style.transition = 'box-shadow .15s';
      card.style.transform  = `perspective(700px) rotateY(${x * MAX_DEG * 2}deg) rotateX(${-y * MAX_DEG * 2}deg) translateY(-5px)`;
      card.style.boxShadow  = `${-x * 18}px ${-y * 10}px 32px rgba(0,0,0,.13)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transition = '';
      card.style.transform  = '';
      card.style.boxShadow  = '';
    });
  });
})();