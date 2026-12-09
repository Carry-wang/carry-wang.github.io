(() => {
  const links = [...document.querySelectorAll('.page-nav a')];
  const sections = links.map(link => document.querySelector(link.getAttribute('href'))).filter(Boolean);
  const setCurrent = id => links.forEach(link => {
    if (link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  let scheduled = false;
  let navigationLockUntil = 0;
  const updateNavigation = () => {
    scheduled = false;
    if (performance.now() < navigationLockUntil) return;
    const current = [...sections].reverse().find(section => section.getBoundingClientRect().top <= 115) || sections[0];
    if (current) setCurrent(current.id);
  };
  links.forEach(link => link.addEventListener('click', () => {
    setCurrent(link.hash.slice(1));
    navigationLockUntil = performance.now() + 850;
    window.setTimeout(updateNavigation, 900);
  }));
  window.addEventListener('scroll', () => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(updateNavigation); }
  }, { passive: true });
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (sections.some(section => section.id === id)) setCurrent(id);
  });
  if (sections.some(section => `#${section.id}` === location.hash)) setCurrent(location.hash.slice(1));
  else updateNavigation();

  const bindPreview = (id, selector, prepare) => {
    const dialog = document.getElementById(id);
    if (!dialog || typeof dialog.showModal !== 'function') return;

    const closeButton = dialog.querySelector('[data-close-preview]');
    let trigger;
    for (const link of document.querySelectorAll(selector)) {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        trigger = link;
        prepare?.(dialog, link);
        dialog.showModal();
        document.body.classList.add('has-dialog');
        closeButton.focus();
      });
    }

    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('has-dialog');
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
  };

  // Count public homepage traffic only, not local previews or mirrors.
  if (location.origin === 'https://carry-wang.github.io' && document.getElementById('busuanzi_value_site_uv')) {
    const counter = document.createElement('script');
    counter.src = 'https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js';
    counter.async = true;
    counter.referrerPolicy = 'strict-origin-when-cross-origin';
    document.body.append(counter);
  }

  bindPreview('paper-preview', '[data-paper-preview]');
  bindPreview('honor-preview', '[data-honor-preview]', (dialog, link) => {
    const award = link.querySelector('.honor-card__award').textContent;
    const competition = link.querySelector('.honor-card__competition').textContent;
    const edition = link.querySelector('.honor-card__edition').textContent;
    const image = dialog.querySelector('img');
    dialog.querySelector('h2').textContent = award;
    dialog.querySelector('.dialog-footer span').textContent = `${competition} · ${edition}`;
    dialog.querySelector('.dialog-footer a').href = link.href;
    image.alt = `${award} certificate · ${competition} · ${edition}`;
    image.src = link.href;
  });
})();
