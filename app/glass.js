// Liquid glass touches, like iOS:
// - whatever you press lights up under your finger, and if you hold it, it grows into a bubble;
// - the tab bar has a glass lens that slides to the screen you pick, and you can drag it across;
// - sheets can be pulled down to close.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('force-motion');
const PRESS = 'button, a.btn, .card-tap, .lib-item, [role="button"]';

// ---------- A bubble under your finger ----------
let pressEl = null, holdT = 0, sx = 0, sy = 0;
function press(e) {
  if (e.button > 0 || e.isPrimary === false) return;
  const el = e.target.closest(PRESS);
  if (!el || el.disabled || (el.closest('#tabs') && !el.classList.contains('tab-main'))) return;
  release();
  const r = el.getBoundingClientRect();
  el.style.setProperty('--px', `${Math.round(e.clientX - r.left)}px`);
  el.style.setProperty('--py', `${Math.round(e.clientY - r.top)}px`);
  el.classList.remove('was-pressed');
  el.classList.add('is-pressed');
  pressEl = el; sx = e.clientX; sy = e.clientY;
  holdT = setTimeout(() => {
    if (pressEl !== el) return;
    el.classList.add('is-held');
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { /* no vibration */ }
  }, 280);
}
function release() {
  clearTimeout(holdT);
  const el = pressEl;
  if (!el) return;
  pressEl = null;
  el.classList.remove('is-pressed', 'is-held');
  el.classList.add('was-pressed');
  setTimeout(() => el.classList.remove('was-pressed'), 520);
}
function follow(e) { if (pressEl && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) release(); }

// ---------- The tab bar lens ----------
let bar = null, drag = null, handledAt = 0;
const lensEl = () => bar && bar.querySelector('.tab-lens');
export function placeLens(instant) {
  if (!bar) return;
  let L = lensEl();
  if (!L) {
    L = document.createElement('span');
    L.className = 'tab-lens';
    L.setAttribute('aria-hidden', 'true');
    bar.prepend(L);
    instant = true;
  }
  const cur = bar.querySelector('.tab[aria-current="page"]');
  if (!cur || !cur.offsetWidth) { L.style.opacity = '0'; return; }
  if (instant || reduced()) L.classList.add('no-anim');
  L.style.opacity = '1';
  L.style.width = `${cur.offsetWidth - 8}px`;
  L.style.translate = `${cur.offsetLeft + 4}px 0`;
  if (L.classList.contains('no-anim')) { void L.offsetWidth; L.classList.remove('no-anim'); }
}
// Sizes are read once when the finger lands, so following it never forces the page to re-measure.
let geo = null, raf = 0, pendX = 0, underNow = null;
function measure() {
  const L = lensEl(), r = bar.getBoundingClientRect();
  geo = { left: r.left, width: r.width, w: L ? L.offsetWidth : 60,
    tabs: [...bar.querySelectorAll('.tab')].map((b) => { const q = b.getBoundingClientRect(); return { b, c: q.left + q.width / 2 }; }) };
}
function lensTo(clientX) {
  const L = lensEl();
  if (!L || !geo) return;
  L.style.opacity = '1';
  L.style.translate = `${Math.max(4, Math.min(geo.width - geo.w - 4, clientX - geo.left - geo.w / 2))}px 0`;
}
function tabAt(clientX) {
  if (!geo) measure();
  let best = null, bd = Infinity;
  for (const { b, c } of geo.tabs) { const d = Math.abs(clientX - c); if (d < bd) { bd = d; best = b; } }
  return best;
}
function markUnder(t) {
  if (t === underNow) return;
  if (underNow) underNow.classList.remove('under');
  if (t) t.classList.add('under');
  underNow = t;
}
function tabsDown(e) {
  const b = e.target.closest('.tab');
  if (!b || b.classList.contains('tab-main') || e.button > 0 || !lensEl()) return;
  drag = { id: e.pointerId, x0: e.clientX, moved: false };
  try { bar.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ }
  measure();
  bar.classList.add('touching');
  const r = b.getBoundingClientRect();
  lensTo(r.left + r.width / 2);
  markUnder(b);
}
function tabsMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.abs(e.clientX - drag.x0) < 6) return;
  if (!drag.moved) { drag.moved = true; bar.classList.add('dragging'); }
  pendX = e.clientX;
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!drag) return; lensTo(pendX); markUnder(tabAt(pendX)); });
}
function tabsUp(e, cancel) {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null;
  cancelAnimationFrame(raf); raf = 0;
  const t = cancel ? null : tabAt(e.clientX);
  bar.classList.remove('touching', 'dragging');
  markUnder(null);
  geo = null;
  handledAt = Date.now();
  if (t) t.click(); // the usual navigation
  placeLens();
}

// ---------- Pull a sheet down to close it ----------
function sheetPull(sheet, scrim, close) {
  let y0 = null, x0 = 0, dy = 0, t0 = 0, on = false;
  sheet.addEventListener('touchstart', (e) => {
    y0 = null;
    if (sheet.scrollTop > 0 || e.touches.length > 1 || sheet.classList.contains('closing')) return;
    if (e.target.closest('input, textarea, select, .chips:not(.seg), .rank-ladder, .ba-strip')) return;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = Date.now(); on = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const y = e.touches[0].clientY, x = e.touches[0].clientX;
    dy = y - y0;
    if (!on) {
      if (dy > 8 && dy > Math.abs(x - x0) && sheet.scrollTop <= 0) { on = true; sheet.classList.add('dragging', 'opened'); }
      else { if (dy < -4 || Math.abs(x - x0) > 10) y0 = null; return; }
    }
    e.preventDefault();
    const d = Math.max(0, dy - 8);
    sheet.style.transform = `translateY(${d}px)`;
    scrim.style.opacity = String(Math.max(0, 1 - d / 420));
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    if (!on) return;
    on = false;
    sheet.classList.remove('dragging');
    const fast = dy / Math.max(1, Date.now() - t0) > 0.8;
    if (dy > 130 || (fast && dy > 60)) close();
    else { sheet.style.transform = ''; scrim.style.opacity = ''; }
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

export function initGlass({ dismiss }) {
  document.documentElement.classList.add('lg');
  document.addEventListener('pointerdown', press, { passive: true });
  document.addEventListener('pointermove', follow, { passive: true });
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', release);
  bar = document.getElementById('tabs');
  if (bar) {
    bar.addEventListener('pointerdown', tabsDown);
    bar.addEventListener('pointermove', tabsMove);
    bar.addEventListener('pointerup', (e) => tabsUp(e, false));
    bar.addEventListener('pointercancel', (e) => tabsUp(e, true));
    // The finger already chose the tab; skip the browser's own click that follows.
    bar.addEventListener('click', (e) => { if (e.isTrusted && Date.now() - handledAt < 600) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener('resize', () => placeLens(true));
  }
  const sheet = document.getElementById('sheet'), scrim = document.getElementById('scrim');
  if (sheet && scrim) sheetPull(sheet, scrim, dismiss);
}
