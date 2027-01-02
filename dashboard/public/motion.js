// Watches what the page draws and animates the difference, so app.js stays free of animation code.
{
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), $ = id => document.getElementById(id), ease = 'cubic-bezier(.2,.9,.3,1)';

  // Cards and rows glide to where they belong, also when a teammate moved them. Finished ones light up once.
  let was = new Map(), view = '';
  const places = () => new Map([...$('view').querySelectorAll('.card,.row')].map(el => { const r = el.getBoundingClientRect(); return [el.dataset.n || el.querySelector('[data-open]')?.dataset.open, { el, x: r.left + scrollX, y: r.top + scrollY, lane: el.closest('.lane')?.dataset.lane }]; }));
  new MutationObserver(() => {
    const now = places(), name = location.hash + document.querySelector('.seg[aria-pressed=true]')?.dataset.sprint, fresh = name !== view;
    if (!calm.matches) for (const [n, p] of now) {
      const o = was.get(n); if (fresh) continue;
      if (!o) p.el.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: ease });
      else if (Math.abs(o.x - p.x) + Math.abs(o.y - p.y) > 2) p.el.animate([{ transform: `translate(${o.x - p.x}px,${o.y - p.y}px)` }, { transform: 'none' }], { duration: 360, easing: ease });
      if (o && p.lane === 'done' && o.lane && o.lane !== 'done') p.el.animate([{ boxShadow: '0 0 0 3px var(--done)' }, { boxShadow: '0 0 0 3px var(--done)', offset: .6 }, { boxShadow: '0 0 0 12px transparent' }], { duration: 1100, easing: 'ease-out' });
    }
    was = now; view = name;
  }).observe($('view'), { childList: true });

  // The progress bar fills from where it was.
  let fill = 0;
  new MutationObserver(() => {
    const b = $('goal').querySelector('.meter b'); if (!b) return; const to = parseFloat(b.style.width) || 0;
    if (!calm.matches && to !== fill) b.animate([{ width: fill + '%' }, { width: to + '%' }], { duration: 600, easing: ease });
    fill = to;
  }).observe($('goal'), { childList: true });

  // The calendar counts up to today, once, when the page opens.
  let counted = false;
  new MutationObserver(() => {
    const days = [...$('strip').querySelectorAll('.past,.today')]; if (counted || !days.length) return; counted = true;
    if (!calm.matches) days.forEach((d, i) => d.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 150 + i * Math.min(70, 900 / days.length), easing: ease, fill: 'backwards' }));
  }).observe($('strip'), { childList: true });
}
