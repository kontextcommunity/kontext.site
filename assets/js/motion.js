/* Shared input/viewport policy. Address-bar resizes must not rebuild scroll scenes. */
(() => {
  const touch = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact = () => touch || innerWidth <= 900;
  let width = innerWidth, height = innerHeight;
  const subscribers = new Set();
  function setViewport() {
    document.documentElement.style.setProperty('--kx-vh', `${height / 100}px`);
  }
  setViewport();
  addEventListener('resize', () => {
    if (compact() && innerWidth === width) return;
    width = innerWidth; height = innerHeight;
    setViewport();
    subscribers.forEach(fn => fn());
  }, { passive: true });
  window.KXMotion = {
    compact, reduced,
    get height() { return height; },
    onResize(fn) { subscribers.add(fn); },
    createScroll(options) {
      if (!compact() && !reduced && window.Lenis) return new Lenis(options);
      let overflow;
      return {
        native: true,
        get scroll() { return scrollY; },
        raf() {}, resize() {},
        on(event, fn) {
          if (event === 'scroll') addEventListener('scroll', () => fn({ scroll: scrollY }), { passive: true });
        },
        scrollTo(target, options = {}) {
          if (typeof target === 'string') target = document.querySelector(target);
          if (target == null) return;
          const top = typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY;
          scrollTo({ top: top + (options.offset || 0), behavior: reduced || options.immediate ? 'instant' : 'smooth' });
        },
        stop() {
          if (overflow !== undefined) return;
          overflow = document.documentElement.style.overflow;
          document.documentElement.style.overflow = 'hidden';
        },
        start() {
          if (overflow === undefined) return;
          document.documentElement.style.overflow = overflow;
          overflow = undefined;
        }
      };
    }
  };
})();
