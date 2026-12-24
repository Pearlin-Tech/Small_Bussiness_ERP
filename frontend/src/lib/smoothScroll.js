// Smooth wheel scrolling for the public site on mouse-driven desktops.
// Off for reduced-motion, touch screens, the workspace, and inside any element that scrolls on its own.
export function initSmoothScroll() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia?.('(pointer: fine)').matches) return;

  let target = window.scrollY;
  let current = window.scrollY;
  let raf = 0;
  let animating = false;

  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const insideScroller = (node) => {
    for (let el = node; el && el !== document.body; el = el.parentElement) {
      const style = window.getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
    }
    return false;
  };

  const step = () => {
    current += (target - current) * 0.13;
    if (Math.abs(target - current) < 0.5) {
      current = target;
      window.scrollTo(0, current);
      animating = false;
      raf = 0;
      return;
    }
    window.scrollTo(0, current);
    raf = requestAnimationFrame(step);
  };

  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey || event.defaultPrevented) return;
    if (window.location.pathname.startsWith('/app')) return;
    if (insideScroller(event.target)) return;
    event.preventDefault();
    if (!animating) {
      current = window.scrollY;
      animating = true;
    }
    target = Math.min(maxScroll(), Math.max(0, target + event.deltaY));
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });

  // Keep the target in sync when the page moves by other means (keyboard, scrollbar, links)
  window.addEventListener('scroll', () => {
    if (!animating) {
      target = window.scrollY;
      current = window.scrollY;
    }
  }, { passive: true });
}
