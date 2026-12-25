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

  // Desktop hover uses real disclosure state so links remain focusable and clickable.
  // Touch/mobile and keyboard retain the native details/summary behavior.
  const desktopMenu = window.matchMedia('(min-width: 1024px)');
  const dropSelector = '.iv-v-header .iv-desktop-nav > .iv-drop';
  const closeTimers = new WeakMap();
  const hoverOpened = new WeakSet();
  const clearDropTimer = (drop) => {
    clearTimeout(closeTimers.get(drop));
    closeTimers.delete(drop);
  };
  const closeDrop = (drop) => {
    clearDropTimer(drop);
    hoverOpened.delete(drop);
    drop.open = false;
  };
  const isInside = (drop, related) => related instanceof Node && drop.contains(related);
  document.addEventListener('pointerover', (event) => {
    if (!desktopMenu.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const drop = event.target.closest(dropSelector);
    if (!drop) return;
    clearDropTimer(drop);
    if (isInside(drop, event.relatedTarget)) return;
    document.querySelectorAll(dropSelector + '[open]').forEach((other) => {
      if (other !== drop) closeDrop(other);
    });
    if (!drop.open) hoverOpened.add(drop);
    drop.open = true;
  });
  document.addEventListener('pointerout', (event) => {
    if (!desktopMenu.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const drop = event.target.closest(dropSelector);
    if (!drop || isInside(drop, event.relatedTarget)) return;
    clearDropTimer(drop);
    closeTimers.set(drop, setTimeout(() => {
      if (!drop.matches(':hover') && !drop.querySelector(':focus-visible')) closeDrop(drop);
    }, 180));
  });
  // Desktop category hover opens one native disclosure; touch and keyboard use summary.
  const subgroupSummary = '.iv-v-header .iv-desktop-nav .iv-multi-menu .iv-menu-subgroup > summary';
  document.addEventListener('pointerover', (event) => {
    if (!desktopMenu.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const summary = event.target.closest(subgroupSummary);
    if (!summary || (event.relatedTarget instanceof Node && summary.contains(event.relatedTarget))) return;
    const group = summary.parentElement;
    group.closest('.iv-menu-children')?.querySelectorAll('.iv-menu-subgroup[open]').forEach((other) => {
      if (other !== group) other.open = false;
    });
    group.open = true;
  });
  document.addEventListener('click', (event) => {
    if (!desktopMenu.matches || event.detail === 0 || (event.pointerType && event.pointerType !== 'mouse') || !(event.target instanceof Element)) return;
    const summary = event.target.closest(subgroupSummary);
    if (summary?.parentElement.open) event.preventDefault();
  }, true);

  // The first mouse click on an already hover-open menu keeps it open.
  // Subsequent clicks, keyboard activation, and touch use the native toggle.
  document.addEventListener('click', (event) => {
    if (!desktopMenu.matches || event.detail === 0 || !(event.target instanceof Element)) return;
    const summary = event.target.closest(dropSelector + ' > summary');
    const drop = summary?.parentElement;
    if (drop?.open && hoverOpened.has(drop)) {
      hoverOpened.delete(drop);
      event.preventDefault();
    }
  }, true);
  document.addEventListener('focusout', (event) => {
    if (!desktopMenu.matches || !(event.target instanceof Element)) return;
    const drop = event.target.closest(dropSelector);
    if (drop && !isInside(drop, event.relatedTarget) && !drop.matches(':hover')) closeDrop(drop);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !desktopMenu.matches) return;
    document.querySelectorAll(dropSelector + '[open]').forEach((drop) => {
      if (drop.contains(document.activeElement)) drop.querySelector('summary')?.focus();
      closeDrop(drop);
    });
  });
  desktopMenu.addEventListener('change', () => {
    if (!desktopMenu.matches) document.querySelectorAll(dropSelector).forEach(closeDrop);
  });


  let gradientSurface = null;
  let backgroundFrame = 0;
  let observedSurface = null;
  let observedShell = null;
  const isTransparent = (color) => !color || color === 'transparent' || /^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(color);
  const gradientOnly = (image) => /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(image) && !/\b(?:url|image-set|cross-fade|element)\(/i.test(image);
  const resetGradientSurface = () => {
    if (!gradientSurface) return;
    gradientSurface.removeAttribute('data-iv-header-gradient');
    gradientSurface.style.removeProperty('--iv-first-gradient-height');
    gradientSurface.style.removeProperty('--iv-first-gradient-offset');
    gradientSurface = null;
  };
  const scheduleHeaderBackground = () => {
    if (!backgroundFrame) backgroundFrame = requestAnimationFrame(syncHeaderBackground);
  };
  const backgroundResize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleHeaderBackground) : null;
  function syncHeaderBackground() {
    backgroundFrame = 0;
    resetGradientSurface();
    const header = document.querySelector('.iv-v-header');
    const shell = header?.querySelector('.iv-nav-shell');
    const main = document.querySelector('#MainContent');
    if (!header || !shell || !main) {
      backgroundResize?.disconnect();
      observedShell = observedSurface = null;
      return;
    }
    const first = Array.from(main.children).find((el) => el.matches('.shopify-section') && !el.hidden && el.getBoundingClientRect().height > 0);
    const candidates = first ? [
      ...first.querySelectorAll(':scope > .iv-v, :scope > .section-background, :scope > .section'),
      first
    ] : [];
    const shellRect = shell.getBoundingClientRect();
    const fullWidth = (el) => {
      const rect = el.getBoundingClientRect();
      return rect.height > 0 && rect.width >= shellRect.width - 3 && getComputedStyle(el).visibility !== 'hidden';
    };
    const surface = candidates.find((el) => {
      if (!fullWidth(el)) return false;
      const style = getComputedStyle(el);
      return gradientOnly(style.backgroundImage) || !isTransparent(style.backgroundColor);
    });
    const source = surface ? getComputedStyle(surface) : null;
    const colors = [source?.backgroundColor, getComputedStyle(main).backgroundColor, main.parentElement && getComputedStyle(main.parentElement).backgroundColor, getComputedStyle(document.body).backgroundColor];
    const color = colors.find((value) => !isTransparent(value)) || '#fffefa';
    const image = source && gradientOnly(source.backgroundImage) ? source.backgroundImage : 'none';
    header.style.setProperty('--iv-first-bg-color', color);
    header.style.setProperty('--iv-first-bg-image', image);
    header.style.removeProperty('--iv-first-bg-size');
    if (surface && image !== 'none' && shellRect.height > 0) {
      const defaultSize = source.backgroundSize.split(',').every((size) => /^auto(?: auto)?$/.test(size.trim()));
      const defaultPosition = source.backgroundPosition.split(',').every((position) => position.trim() === '0% 0%');
      if (defaultSize && defaultPosition) {
        const height = (surface.getBoundingClientRect().height + shellRect.height) + 'px';
        header.style.setProperty('--iv-first-bg-size', '100% ' + height);
        surface.style.setProperty('--iv-first-gradient-height', height);
        surface.style.setProperty('--iv-first-gradient-offset', shellRect.height + 'px');
        surface.setAttribute('data-iv-header-gradient', '');
        gradientSurface = surface;
      }
    }
    if (backgroundResize && (observedSurface !== (surface || first) || observedShell !== shell)) {
      backgroundResize.disconnect();
      observedShell = shell;
      observedSurface = surface || first;
      backgroundResize.observe(shell);
      if (observedSurface) backgroundResize.observe(observedSurface);
    }
  }
  syncHeaderBackground();
  window.addEventListener('resize', scheduleHeaderBackground, { passive: true });
  window.addEventListener('pageshow', scheduleHeaderBackground);
  document.fonts?.ready.then(scheduleHeaderBackground);
  ['shopify:section:load', 'shopify:section:unload', 'shopify:section:reorder'].forEach((name) => {
    document.addEventListener(name, scheduleHeaderBackground);
  });

  // Keep the original header in layout and slide it away only on downward scroll.
  const scrollContainer = () => document.querySelector('#header-group')?.closest('.page-wrapper');
  const scrollPosition = () => Math.max(0, scrollContainer()?.scrollTop || 0, window.scrollY || 0, document.scrollingElement?.scrollTop || 0);
  const backToTop = document.createElement('button');
  backToTop.type = 'button';
  backToTop.className = 'iv-back-to-top';
  backToTop.setAttribute('aria-label', 'Back to top');
  backToTop.title = 'Back to top';
  backToTop.textContent = '↑';
  backToTop.hidden = true;
  document.body.appendChild(backToTop);
  backToTop.addEventListener('click', (event) => {
    const behavior = motion.matches ? 'instant' : 'smooth';
    const container = scrollContainer();
    if (container && container.scrollTop > 0) {
      container.scrollTo({ top: 0, behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
    if (event.detail === 0) {
      document.querySelector('.iv-v-header .iv-brand')?.focus({ preventScroll: true });
    }
  });
  let lastY = scrollPosition();
  let direction = 0;
  let travel = 0;
  let scheduled = false;
  const setHeader = () => {
    const y = scrollPosition();
    backToTop.hidden = y < 400;
    const delta = y - lastY;
    const nextDirection = Math.sign(delta);
    if (nextDirection && nextDirection !== direction) {
      direction = nextDirection;
      travel = 0;
    }
    travel += Math.abs(delta);
    const group = document.querySelector('#header-group:has(.iv-v-header)');
    if (group) {
      const header = group.querySelector('.iv-v-header');
      // The contact bar scrolls away normally; only the navigation sticks.
      const contactBar = header.querySelector('.iv-top');
      const contactHeight = (contactBar?.getBoundingClientRect().height || 0) + 'px';
      if (group.style.getPropertyValue('--iv-contact-height') !== contactHeight) {
        group.style.setProperty('--iv-contact-height', contactHeight);
      }
      header.classList.toggle('is-scrolled', y > 48);
      const interacting = header.querySelector('details[open], :focus-visible');
      if (y <= 8 || interacting || (direction < 0 && travel >= 4)) {
        group.classList.remove('iv-header-hidden');
      } else if (direction > 0 && travel >= 6 && y > group.offsetHeight) {
        group.classList.add('iv-header-hidden');
      }
    }
    lastY = y;
    scheduled = false;
  };
  const onScroll = (event) => {
    // Horizon may scroll its page wrapper; ignore carousels and dropdown scrolling.
    const target = event.target;
    if (target !== document && target !== window && target !== document.scrollingElement && target !== scrollContainer()) return;
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(setHeader);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', setHeader, { passive: true });
  document.addEventListener('focusin', (event) => {
    event.target.closest?.('#header-group')?.classList.remove('iv-header-hidden');
  });
  document.addEventListener('shopify:section:select', (event) => {
    event.target.closest?.('#header-group')?.classList.remove('iv-header-hidden');
  });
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
