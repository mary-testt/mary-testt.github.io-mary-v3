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
  showPageLoader();
  setTimeout(() => { location.href = href; }, 600);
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
//  3D CARD TILT
// ════════════════════════════════════════
(function () {
  if (!supportsFinePointer() || prefersReducedMotion()) return;

  const TILT_SEL = '.ac-card, .attr-card, .foundation-card, .empaque-card, .lv-card, .ext-card';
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