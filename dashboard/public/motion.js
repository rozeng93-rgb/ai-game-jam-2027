// Watches what the page draws and animates the difference, so app.js stays free of animation code.
{
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), $ = id => document.getElementById(id), ease = 'cubic-bezier(.2,.9,.3,1)';
  const colors = ['#4a35d4', '#d92a4b', '#ffe08a', '#57b94e', '#5cc8ee'];
  function burst(x, y, n) {
    if (calm.matches) return;
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i'), a = Math.random() * 6.3, r = 50 + Math.random() * 90; b.className = 'bit';
      b.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % 5]}`; document.body.append(b);
      b.animate([{ transform: 'scale(.4)' }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r - 50}px) rotate(200deg)`, opacity: 1, offset: .45 }, { transform: `translate(${Math.cos(a) * r * 1.2}px,${Math.sin(a) * r + 110}px) rotate(520deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.5,1)' }).onfinish = () => b.remove();
    }
  }
  const middle = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // Cards and rows glide to where they belong, also when a teammate moved them.
  let was = new Map(), view = '';
  const places = () => new Map([...$('view').querySelectorAll('.card,.row')].map(el => { const r = el.getBoundingClientRect(); return [el.dataset.n || el.querySelector('[data-open]')?.dataset.open, { el, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, lane: el.closest('.lane')?.dataset.lane }]; }));
  new MutationObserver(() => {
    const now = places(), name = location.hash + document.querySelector('.isle[aria-pressed=true]')?.dataset.week, fresh = name !== view; let k = 0;
    if (!calm.matches) for (const [n, p] of now) {
      const o = was.get(n);
      if (o && !fresh) {
        if (Math.abs(o.x - p.x) + Math.abs(o.y - p.y) > 2) p.el.animate([{ transform: `translate(${o.x - p.x}px,${o.y - p.y}px) rotate(${o.lane !== p.lane ? 2 : 0}deg)` }, { transform: 'none' }], { duration: 380, easing: ease });
      } else p.el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: Math.min(k++, 12) * 35, easing: ease, fill: 'backwards' });
      if (o && !fresh && p.lane === 'done' && o.lane && o.lane !== 'done') burst(p.x - scrollX + p.w / 2, p.y - scrollY + p.h / 2, 26);
    }
    was = now; view = name;
  }).observe($('view'), { childList: true });

  // The progress bar fills from where it was. Reaching the week's goal gets a bigger cheer.
  let fill = 0, goal = '', reached = false;
  new MutationObserver(() => {
    const b = $('goal').querySelector('.meter b'), g = $('goal').querySelector('h2')?.textContent, r = /^Goal reached/.test($('goal').querySelector('[data-goal]')?.textContent); if (!b) return;
    const to = parseFloat(b.style.width) || 0;
    if (!calm.matches && to !== fill) b.animate([{ width: fill + '%' }, { width: to + '%' }], { duration: 600, easing: ease });
    if (r && !reached && g === goal) burst(...middle($('goal').querySelector('[data-goal]')), 70);
    fill = to; goal = g; reached = r;
  }).observe($('goal'), { childList: true });

  // The marker for today is a small boat that sails in along the route once.
  const BOAT = '<g class="boat"><path d="M-3-50V-10" fill="none"/><path d="M1-50Q25-34 23-15H1z" fill="var(--bg)"/><path d="M-7-44Q-22-28-21-15H-7z" fill="var(--hot)"/><path d="M-27-10H29Q24 6 10 6H-12Q-24 6-27-10z" fill="var(--hot)"/></g>';
  let sailed = false;
  const dress = () => {
    const svg = $('map').querySelector('svg'), pin = svg?.querySelector('.pin'); if (!svg) return;
    svg.style.setProperty('--t', `-${Math.round(performance.now())}ms`);
    svg.querySelectorAll('.isle[data-week="3"] g g').forEach(g => g.classList.add('palm'));
    svg.querySelector('.isle[data-week="4"] g path:last-of-type')?.classList.add('flag');
    if (!pin) return;
    const at = pin.parentNode, [x, y] = at.getAttribute('transform').match(/-?[\d.]+/g).map(Number); at.innerHTML = BOAT;
    if (sailed || calm.matches || !svg.closest('header') || !$('tabs').childElementCount) return;
    sailed = true;
    const dots = [...svg.querySelectorAll('circle[stroke-width="2.5"]')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]).filter(d => d[0] <= x);
    at.animate([[-60, y], ...dots, [x, y]].map(d => ({ transform: `translate(${d[0]}px,${d[1]}px)` })), { duration: 1300 + dots.length * 60, easing: 'ease-out' });
  };
  new MutationObserver(dress).observe($('map'), { childList: true }); dress();
}
