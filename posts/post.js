(() => {
  const toc = document.querySelector('.toc');
  if (!toc) return;
  const compact = matchMedia('(max-width: 70rem)');
  const syncLayout = () => { toc.open = !compact.matches; };
  syncLayout();
  compact.addEventListener('change', syncLayout);

  const links = [...toc.querySelectorAll('a')].map(link => ({
    link, heading: document.getElementById(link.hash.slice(1)),
  }));
  let current;
  let pending = false;
  const update = () => {
    pending = false;
    const active = [...links].reverse().find(({ heading }) => heading.getBoundingClientRect().top < 115) || links[0];
    if (current === active) return;
    current?.link.removeAttribute('aria-current');
    active.link.setAttribute('aria-current', 'location');
    const oldGroup = current?.link.closest('details.toc-group');
    const newGroup = active.link.closest('details.toc-group');
    if (oldGroup !== newGroup) {
      if (oldGroup && !oldGroup.contains(document.activeElement)) oldGroup.open = false;
      if (newGroup) newGroup.open = true;
    }
    current = active;
  };
  const schedule = () => {
    if (!pending) requestAnimationFrame(update);
    pending = true;
  };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('load', schedule);
  update();
})();
