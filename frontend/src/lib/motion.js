// Scroll reveal for public-site sections and cards. Content is visible by default; the hidden start state
// only applies once this script has run and the visitor has not asked for reduced motion.
const REVEAL_SELECTOR = [
  '.section-band',
  '.editorial-white-band',
  '.rich-footer',
  '.mo-reveal',
  '[data-reveal]',
  '.reviews-grid > *',
  '.wl__card',
].join(', ');

export function initMotion() {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const root = document.documentElement;
  root.classList.add('mo-js');

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );

  const watched = new WeakSet();
  const observe = (el) => {
    if (watched.has(el)) return;
    watched.add(el);
    const siblings = el.parentElement ? Array.from(el.parentElement.children) : [el];
    const index = Math.min(siblings.indexOf(el), 8);
    el.style.setProperty('--mo-i', String(Math.max(0, index)));
    io.observe(el);
  };
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches?.(REVEAL_SELECTOR)) observe(node);
    node.querySelectorAll?.(REVEAL_SELECTOR).forEach(observe);
  };

  scan(document.body);
  const mutations = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach(scan);
    }
  });
  mutations.observe(document.body, { childList: true, subtree: true });
}
