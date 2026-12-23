/**
 * Motion layer for the portals, built on the Motion library (https://motion.dev).
 *
 * The portal script shows and hides views by toggling the `hidden` class. This
 * module watches those toggles and animates them, so features never have to know
 * about animation. The few effects that need data (counters, charts, toasts) are
 * exposed on `window.EcoMotion`.
 *
 * House rules:
 *  - Student screens settle in ~0.4s; faculty and admin tools stay under 0.3s.
 *  - Only transform, opacity, filter and clip-path are animated.
 *  - Exits are shorter and smaller than entrances.
 *  - Nothing loops, and keyboard-driven actions are never delayed by motion.
 *  - With "reduce motion" on, movement is dropped and only short fades remain.
 */
import { animate, stagger } from 'motion';

type Frames = Record<string, unknown>;
type Playback = ReturnType<typeof animate>;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SETTLE = { type: 'spring', duration: 0.42, bounce: 0 } as const;
const QUICK = { type: 'spring', duration: 0.26, bounce: 0 } as const;
const EXIT = { duration: 0.15, ease: EASE_OUT } as const;

const MOVEMENT = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate', 'filter', 'clipPath', 'pathLength'];
const INLINE_STYLES = ['opacity', 'transform', 'filter', 'clip-path', 'will-change'];

/** Runs an animation, then removes its inline styles so they never trap fixed children. */
function play(target: Element | Element[], frames: Frames, options: object, keepStyles = false): Playback | null {
  const elements = Array.isArray(target) ? target : [target];
  if (elements.length === 0) return null;

  let safeFrames = frames;
  let safeOptions = options;
  if (reducedMotion.matches) {
    safeFrames = Object.fromEntries(Object.entries(frames).filter(([key]) => !MOVEMENT.includes(key)));
    safeOptions = { duration: 0.12 };
    if (Object.keys(safeFrames).length === 0) return null;
  }

  const playback = animate(elements as HTMLElement[], safeFrames as never, safeOptions as never) as Playback;
  if (!keepStyles) {
    playback.then(() => {
      for (const el of elements) INLINE_STYLES.forEach((p) => (el as HTMLElement).style.removeProperty(p));
    });
  }
  return playback;
}

const isVisible = (el: Element): boolean => (el as HTMLElement).offsetParent !== null || el.getClientRects().length > 0;
const isStudentScreen = (el: Element): boolean =>
  !el.closest('#adminPortalView') && !el.id.startsWith('teacher');

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

/** When each section last opened: lists only cascade on arrival, not on every filter keystroke. */
let lastSectionOpen = 0;
const cascaded = new WeakMap<Element, number>();

function enterSection(section: Element): void {
  lastSectionOpen = performance.now();
  const spring = isStudentScreen(section) ? SETTLE : QUICK;
  const blocks = [...section.children].filter(isVisible).slice(0, 8);
  play(blocks, { opacity: [0, 1], y: [10, 0] }, { ...spring, delay: stagger(0.045) });
}

function cascade(list: Element): void {
  const now = performance.now();
  if (now - lastSectionOpen > 1500 || cascaded.get(list) === lastSectionOpen) return;
  cascaded.set(list, lastSectionOpen);
  const items = [...list.children].filter(isVisible).slice(0, 12);
  play(items, { opacity: [0, 1], y: [8, 0] }, { ...QUICK, delay: stagger(0.03) });
}

function enterLogin(root: Element): void {
  const find = (selector: string) => [...root.querySelectorAll(selector)];
  play(find('[data-intro="image"]'), { clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)'] }, { duration: 0.9, ease: EASE_OUT });
  play(find('[data-intro="copy"]'), { opacity: [0, 1], y: [14, 0], filter: ['blur(6px)', 'blur(0px)'] }, { ...SETTLE, duration: 0.6, delay: stagger(0.08, { startDelay: 0.3 }) });
  play(find('[data-intro="field"]'), { opacity: [0, 1], y: [12, 0] }, { ...SETTLE, delay: stagger(0.05, { startDelay: 0.15 }) });
  // The leaf sketches itself once, like a pen on a tablet.
  play(find('[data-intro="leaf"] path'), { pathLength: [0, 1], opacity: [0, 1] }, { duration: 1.1, ease: EASE_OUT, delay: stagger(0.12, { startDelay: 0.5 }) });
}

function enterPortal(view: Element): void {
  lastSectionOpen = performance.now();
  play(view, { opacity: [0, 1] }, { duration: 0.25, ease: EASE_OUT });
  play([...view.querySelectorAll('[data-portal-part]')].filter(isVisible), { opacity: [0, 1], y: [14, 0] }, { ...SETTLE, delay: stagger(0.06) });
}

// ---------------------------------------------------------------------------
// Overlays: dialogs, menus and the assistant panel animate both in and out
// ---------------------------------------------------------------------------

type Overlay = 'dialog' | 'menu' | 'panel';
const closing = new WeakMap<Element, () => void>();
const shownAs = new WeakMap<Element, string>();
const returnFocus = new WeakMap<Element, HTMLElement>();

function openOverlay(el: HTMLElement, kind: Overlay): void {
  closing.get(el)?.();
  shownAs.set(el, getComputedStyle(el).display);
  if (kind === 'dialog') {
    const panel = el.firstElementChild as HTMLElement | null;
    play(el, { opacity: [0, 1] }, { duration: 0.18, ease: EASE_OUT });
    if (!panel) return;
    play(panel, { opacity: [0, 1], y: [16, 0], scale: [0.97, 1] }, SETTLE);
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    const heading = panel.querySelector('h2, h3');
    if (heading) panel.setAttribute('aria-label', heading.textContent?.trim() || 'Dialog');
    if (document.activeElement instanceof HTMLElement) returnFocus.set(el, document.activeElement);
    const field = panel.querySelector<HTMLElement>('input:not([type=hidden]):not([type=file]), textarea, select');
    (panel.querySelector<HTMLElement>('[data-autofocus]') || field || panel.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  } else if (kind === 'menu') {
    el.style.transformOrigin = 'top right';
    play(el, { opacity: [0, 1], scale: [0.95, 1], y: [-4, 0] }, { ...QUICK, duration: 0.2 });
  } else {
    el.style.transformOrigin = 'bottom right';
    play(el, { opacity: [0, 1], scale: [0.95, 1], y: [14, 0] }, SETTLE);
  }
}

function closeOverlay(el: HTMLElement, kind: Overlay): void {
  const display = shownAs.get(el);
  if (!display || display === 'none') return;
  shownAs.delete(el);
  // The `hidden` class is already set, so app state is correct. Keep painting until the exit ends.
  el.style.setProperty('display', display, 'important');
  el.style.pointerEvents = 'none';
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    closing.delete(el);
    el.style.removeProperty('display');
    el.style.removeProperty('pointer-events');
    INLINE_STYLES.forEach((p) => el.style.removeProperty(p));
  };
  closing.set(el, finish);
  const panel = kind === 'dialog' ? el.firstElementChild : null;
  if (panel) play(panel, { y: [0, 8], scale: [1, 0.985] }, EXIT);
  const fade = play(el, kind === 'dialog' ? { opacity: [1, 0] } : { opacity: [1, 0], scale: [1, 0.97] }, EXIT, true);
  if (fade) fade.then(finish);
  else finish();
  returnFocus.get(el)?.focus({ preventScroll: true });
  returnFocus.delete(el);
}

const isOpen = (el: Element): boolean => !el.classList.contains('hidden') && isVisible(el);

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' && event.key !== 'Tab') return;
  const dialog = [...document.querySelectorAll<HTMLElement>('[id$="Modal"]')].filter(isOpen).pop();
  if (!dialog) return;
  if (event.key === 'Escape') {
    dialog.querySelector<HTMLElement>('[data-close]')?.click();
    return;
  }
  // Keep Tab inside the open dialog.
  const stops = [...dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([type=hidden]), select, textarea')].filter(isVisible);
  if (stops.length === 0) return;
  const [first, last] = [stops[0], stops[stops.length - 1]];
  const leaving = event.shiftKey ? document.activeElement === first : document.activeElement === last;
  if (leaving || !dialog.contains(document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
});

// ---------------------------------------------------------------------------
// Watching the portal script
// ---------------------------------------------------------------------------

function kindOf(el: Element): Overlay | 'login' | 'portal' | 'section' | null {
  const { id } = el;
  if (!id) return null;
  if (id === 'mainContainer') return 'login';
  if (id === 'dashboardView' || id === 'adminPortalView') return 'portal';
  if (id === 'aiAssistantWidget') return 'panel';
  if (id.endsWith('Modal')) return 'dialog';
  if (id.endsWith('Section') || id.startsWith('examView-') || id.startsWith('gradingView-')) return 'section';
  if (id.endsWith('Dropdown') || id.startsWith('cardMenu-')) return 'menu';
  return null;
}

new MutationObserver((records) => {
  const seen = new Set<Element>();
  for (const record of records) {
    const el = record.target as HTMLElement;
    if (record.type === 'childList') {
      if (el.hasAttribute('data-stagger')) cascade(el);
      continue;
    }
    if (seen.has(el)) continue;
    seen.add(el);
    const kind = kindOf(el);
    if (!kind) continue;
    const was = (record.oldValue || '').split(/\s+/).includes('hidden');
    const now = el.classList.contains('hidden');
    if (was === now) continue;
    if (kind === 'dialog' || kind === 'menu' || kind === 'panel') {
      if (now) closeOverlay(el, kind);
      else openOverlay(el, kind);
    } else if (!now && isVisible(el)) {
      if (kind === 'section') enterSection(el);
      else if (kind === 'portal') enterPortal(el);
      else enterLogin(el);
    }
  }
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

// Press feedback for pointer users. Keyboard activation stays instant.
document.addEventListener('pointerdown', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('button:not([disabled]), [data-press]');
  if (!button || reducedMotion.matches) return;
  animate(button, { scale: button.offsetWidth > 260 ? 0.985 : 0.97 }, { duration: 0.09, ease: EASE_OUT });
  const release = () => {
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    play(button, { scale: 1 }, { ...QUICK, duration: 0.3 });
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
});

// ---------------------------------------------------------------------------
// Effects the portal script asks for by name
// ---------------------------------------------------------------------------

const numberPattern = /-?[\d,]+(\.\d+)?/;

const EcoMotion = {
  /** Rolls a figure to its new value. `text` may carry a unit: "92.4%", "1,420", "3 pending". */
  count(el: HTMLElement | null, text: string): void {
    if (!el) return;
    const target = numberPattern.exec(text);
    const from = Number(el.dataset.count || 0);
    if (!target || reducedMotion.matches) {
      el.textContent = text;
      return;
    }
    const to = Number(target[0].replace(/,/g, ''));
    el.dataset.count = String(to);
    if (from === to) {
      el.textContent = text;
      return;
    }
    const decimals = target[1] ? target[1].length - 1 : 0;
    const grouped = target[0].includes(',');
    animate(from, to, {
      duration: 0.7,
      ease: EASE_OUT,
      onUpdate: (value: number) => {
        const shown = grouped ? Math.round(value).toLocaleString('en-US') : value.toFixed(decimals);
        el.textContent = text.replace(numberPattern, shown);
      },
      onComplete: () => { el.textContent = text; },
    });
  },

  /** Grows chart bars from their baseline. */
  bars(container: Element | null, axis: 'x' | 'y' = 'y'): void {
    if (!container) return;
    const bars = [...container.querySelectorAll<HTMLElement>('[data-bar]')];
    bars.forEach((bar) => { bar.style.transformOrigin = axis === 'y' ? 'bottom' : 'left'; });
    play(bars, axis === 'y' ? { scaleY: [0, 1] } : { scaleX: [0, 1] }, { ...SETTLE, duration: 0.6, delay: stagger(0.05) });
  },

  /** Draws a line chart from left to right, then fades in its points. */
  line(svg: Element | null): void {
    if (!svg) return;
    play([...svg.querySelectorAll('[data-line]')], { pathLength: [0, 1] }, { duration: 0.9, ease: EASE_OUT });
    play([...svg.querySelectorAll('[data-point]')], { opacity: [0, 1] }, { duration: 0.25, delay: stagger(0.07, { startDelay: 0.25 }) });
  },

  /** Slides the shared highlight behind the active item of a nav or segmented control. */
  pill(container: HTMLElement | null, active: HTMLElement | null): void {
    if (!container || !active || !isVisible(active)) return;
    let pill = container.querySelector<HTMLElement>(':scope > .nav-pill');
    const isNew = !pill;
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'nav-pill';
      pill.setAttribute('aria-hidden', 'true');
      container.prepend(pill);
    }
    const { offsetLeft: x, offsetTop: y, offsetWidth, offsetHeight } = active;
    pill.style.width = `${offsetWidth}px`;
    pill.style.height = `${offsetHeight}px`;
    if (isNew || reducedMotion.matches) animate(pill, { x, y }, { duration: 0 });
    else animate(pill, { x, y }, { ...QUICK, duration: 0.32 });
  },

  toastIn(el: HTMLElement): void {
    play(el, { opacity: [0, 1], y: [18, 0], scale: [0.97, 1] }, SETTLE);
  },

  toastOut(el: HTMLElement): void {
    const out = play(el, { opacity: [1, 0], y: [0, 8] }, EXIT, true);
    if (out) out.then(() => el.remove());
    else el.remove();
  },

  /** A new chat bubble, reply or row arriving. */
  arrive(el: Element | null): void {
    if (el) play(el, { opacity: [0, 1], y: [8, 0] }, QUICK);
  },

  /** A notebook page turning: +1 for next, -1 for previous. */
  turnPage(direction: number): void {
    const page = document.getElementById('bookPaperContainer');
    if (page) play(page, { opacity: [0.35, 1], x: [28 * direction, 0] }, QUICK);
  },

  /** A short shake for a rejected sign-in. */
  reject(el: Element | null): void {
    if (el) play(el, { x: [0, -7, 5, -3, 0] }, { duration: 0.34, ease: 'easeOut' });
  },
};

export type EcoMotionApi = typeof EcoMotion;
declare global {
  interface Window { EcoMotion?: EcoMotionApi }
}
window.EcoMotion = EcoMotion;

// The view that was already on screen before this module loaded.
const login = document.getElementById('mainContainer');
if (login && isVisible(login)) enterLogin(login);
else [...document.querySelectorAll('#dashboardView, #adminPortalView')].filter(isVisible).forEach(enterPortal);
window.dispatchEvent(new Event('ecomotion:ready'));
