(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!customElements.get('iv-card-rail')) {
    customElements.define('iv-card-rail', class extends HTMLElement {
      connectedCallback() {
        if (this.controller) return;
        this.track = this.querySelector('[data-iv-track]');
        if (!this.track || this.track.children.length === 0) return;
        this.controller = new AbortController();
        const options = { signal: this.controller.signal };
        this.track.tabIndex = 0;
        const controls = document.createElement('div');
        controls.className = 'iv-rail-controls';
        controls.hidden = true;
        const progress = document.createElement('div');
        progress.className = 'iv-rail-progress';
        progress.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('span');
        progress.append(fill);
        const makeButton = (label, arrow) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'iv-rail-button';
          button.setAttribute('aria-label', label);
          button.textContent = arrow;
          return button;
        };
        const previous = makeButton(this.dataset.prev, '←');
        const next = makeButton(this.dataset.next, '→');
        controls.append(progress, previous, next);
        this.append(controls);
        this.controls = controls;
        const update = () => {
          if (!this.track.clientWidth) return;
          const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
          const position = Math.min(max, Math.max(0, this.track.scrollLeft));
          const visible = max > 3;
          controls.hidden = !visible;
          previous.disabled = position <= 2;
          next.disabled = position >= max - 2;
          const fraction = this.track.clientWidth / Math.max(this.track.scrollWidth, 1);
          const width = Math.min(1, fraction);
          const travel = max ? position / max : 0;
          fill.style.width = (width * 100) + '%';
          fill.style.transform = 'translateX(' + (travel * (1 - width) / Math.max(width, .001) * 100) + '%)';
        };
        const move = (dir) => {
          const item = this.track.firstElementChild;
          const gap = parseFloat(getComputedStyle(this.track).columnGap) || 0;
          const distance = item.getBoundingClientRect().width + gap;
          this.track.scrollBy({ left: dir * distance, behavior: motion.matches ? 'instant' : 'smooth' });
        };
        previous.addEventListener('click', () => move(-1), options);
        next.addEventListener('click', () => move(1), options);
        this.track.addEventListener('scroll', update, { ...options, passive: true });
        this.track.addEventListener('keydown', (event) => {
          if (event.target !== this.track || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
          event.preventDefault();
          if (event.key === 'Home' || event.key === 'End') {
            this.track.scrollTo({ left: event.key === 'Home' ? 0 : this.track.scrollWidth, behavior: motion.matches ? 'instant' : 'smooth' });
          } else move(event.key === 'ArrowRight' ? 1 : -1);
        }, options);
        this.resize = new ResizeObserver(update);
        this.resize.observe(this.track);
        this.dataset.ready = '';
        update();
      }
      disconnectedCallback() {
        this.controller?.abort();
        this.resize?.disconnect();
        this.controls?.remove();
        this.controller = null;
        delete this.dataset.ready;
      }
    });
  }
  let scheduled = false;
  const setHeader = () => {
    document.querySelectorAll('.iv-v-header').forEach((header) => {
      header.classList.toggle('is-scrolled', window.scrollY > 48);
    });
    scheduled = false;
  };
  window.addEventListener('scroll', () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(setHeader);
    }
  }, { passive: true });
  setHeader();
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      if (!motion.matches && !window.Shopify?.designMode) entry.target.classList.add('iv-motion-enter');
      observer.unobserve(entry.target);
    });
  }, { threshold: .12 }) : null;
  const registerMotion = (root = document) => {
    if (!observer || motion.matches || window.Shopify?.designMode) return;
    root.querySelectorAll('[data-iv-reveal], [data-iv-region]:not(.iv-region--hero) .iv-wrap > :first-child, [data-iv-region] .iv-mobile-copy, [data-iv-region] .iv-final').forEach((element) => {
      if (!element.classList.contains('iv-motion-enter')) observer.observe(element);
    });
  };
  registerMotion();
  document.addEventListener('shopify:section:load', (event) => {
    setHeader();
    registerMotion(event.target);
  });
  document.addEventListener('shopify:block:select', (event) => {
    const rail = event.target.closest?.('iv-card-rail');
    if (!rail) return;
    const track = rail.querySelector('[data-iv-track]');
    if (track && track.contains(event.target)) {
      const item = event.target.closest('article');
      if (item) track.scrollBy({ left: item.getBoundingClientRect().left - track.getBoundingClientRect().left, behavior: 'instant' });
    }
  });
})();
