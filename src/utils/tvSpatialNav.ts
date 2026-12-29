import { playSfx } from './sfxEngine';

/**
 * VISTUNO 10-Foot Smart TV Spatial Navigation Engine (Android TV / Google TV D-Pad)
 *
 * Implements Google Android TV Leanback directional focus rules inside Web / Capacitor WebView:
 * - Every visible interactive control (button, input, textarea, select, a[href], [role="switch"],
 *   [role="checkbox"], [data-focusable="true"]) is automatically D-Pad navigable.
 * - Automatic modal Focus Trap via [data-tv-scope="modal"] (or [role="dialog"]).
 * - Automatic initial focus on [data-tv-autofocus="true"] (or first visible control) whenever
 *   a new screen or modal mounts — prevents dead-focus screens on Android TV boot!
 * - Smart <input> handling: ArrowUp/ArrowDown escape inputs seamlessly; ArrowLeft/ArrowRight
 *   escape when the text caret reaches the start/end; Enter/DPAD_CENTER triggers virtual keyboard
 *   or advances/submits; Backspace deletes text inside inputs and triggers TV Back outside inputs.
 * - Hardware Back button (Escape / BrowserBack / GoBack / keyCode 4 / 10009) dispatches
 *   `vistuno:tv-back` so modals, player, and views step back predictably.
 */

type Direction = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  '[role="checkbox"]:not([aria-disabled="true"])',
  '[tabindex]:not([tabindex="-1"])',
  '[data-focusable="true"]',
].join(',');

let currentFocusedEl: HTMLElement | null = null;
let isKeyboardNavMode = false;

function isTextInput(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  const t = (el as HTMLInputElement).type.toLowerCase();
  return ['text', 'password', 'url', 'search', 'email', 'tel', 'number'].includes(t);
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.dataset.tvSkip === 'true') return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) < 0.05) {
    return false;
  }
  if (style.pointerEvents === 'none') return false;
  return true;
}

/**
 * Returns the highest-priority active focus scope (topmost open modal/dialog or document.body).
 */
function getActiveScope(): HTMLElement {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope="modal"], [role="dialog"][aria-modal="true"]')
  ).filter((node) => {
    const style = window.getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 20 && rect.height > 20;
  });

  if (scopes.length > 0) {
    return scopes[scopes.length - 1];
  }
  return document.body;
}

function getCandidates(scope: HTMLElement): HTMLElement[] {
  const raw = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return raw.filter((el) => isElementVisible(el));
}

function setVisualFocus(el: HTMLElement | null, opts: { scroll?: boolean; sound?: boolean; focusDom?: boolean } = {}) {
  const { scroll = true, sound = false, focusDom = true } = opts;
  if (currentFocusedEl && currentFocusedEl !== el) {
    currentFocusedEl.removeAttribute('data-focused');
  }
  currentFocusedEl = el;

  if (!el) return;

  if (isKeyboardNavMode) {
    el.setAttribute('data-focused', 'true');
  }

  if (focusDom && document.activeElement !== el) {
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  if (scroll) {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    } catch {
      el.scrollIntoView();
    }
  }

  if (sound) {
    playSfx('focus');
  }
}

function findNextCandidate(
  current: HTMLElement,
  candidates: HTMLElement[],
  dir: Direction
): HTMLElement | null {
  const cr = current.getBoundingClientRect();
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    if (cand === current) continue;
    const r = cand.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    const dx = x - cx;
    const dy = y - cy;

    let primary = 0;
    let secondary = 0;
    let hasOverlap = false;

    if (dir === 'right') {
      // Must be strictly to the right (center ahead, and not mostly behind)
      if (dx <= 6 || r.left < cr.left + 2) continue;
      primary = Math.max(0, r.left - cr.right) + dx * 0.35;
      secondary = Math.abs(dy);
      hasOverlap = Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top) > 6;
    } else if (dir === 'left') {
      if (dx >= -6 || r.right > cr.right - 2) continue;
      primary = Math.max(0, cr.left - r.right) + Math.abs(dx) * 0.35;
      secondary = Math.abs(dy);
      hasOverlap = Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top) > 6;
    } else if (dir === 'down') {
      if (dy <= 6 || r.top < cr.top + 2) continue;
      primary = Math.max(0, r.top - cr.bottom) + dy * 0.35;
      secondary = Math.abs(dx);
      hasOverlap = Math.min(cr.right, r.right) - Math.max(cr.left, r.left) > 6;
    } else {
      if (dy >= -6 || r.bottom > cr.bottom - 2) continue;
      primary = Math.max(0, cr.top - r.bottom) + Math.abs(dy) * 0.35;
      secondary = Math.abs(dx);
      hasOverlap = Math.min(cr.right, r.right) - Math.max(cr.left, r.left) > 6;
    }

    // Strongly prefer aligned elements in the same row/column (Leanback 10-foot rule)
    const secondaryWeight = hasOverlap ? 0.55 : 2.6;
    const score = primary + secondary * secondaryWeight;

    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

export function focusInitialInScope(force = false): void {
  const scope = getActiveScope();
  const active = document.activeElement as HTMLElement | null;

  if (!force && active && active !== document.body && scope.contains(active) && isElementVisible(active)) {
    if (isKeyboardNavMode) {
      setVisualFocus(active, { scroll: false, sound: false, focusDom: false });
    }
    return;
  }

  const autoTarget = scope.querySelector<HTMLElement>('[data-tv-autofocus="true"]');
  if (autoTarget && isElementVisible(autoTarget)) {
    setVisualFocus(autoTarget, { scroll: false, sound: false, focusDom: true });
    return;
  }

  const candidates = getCandidates(scope);
  if (candidates.length > 0) {
    setVisualFocus(candidates[0], { scroll: false, sound: false, focusDom: true });
  }
}

export function initTvSpatialNavigation(): () => void {
  if (typeof window === 'undefined') return () => {};

  const enableTvMode = () => {
    if (!isKeyboardNavMode) {
      isKeyboardNavMode = true;
      document.documentElement.setAttribute('data-tv-nav', 'true');
    }
  };

  const disableTvMode = () => {
    if (isKeyboardNavMode) {
      isKeyboardNavMode = false;
      document.documentElement.removeAttribute('data-tv-nav');
      if (currentFocusedEl) {
        currentFocusedEl.removeAttribute('data-focused');
      }
    }
  };

  const onPointerDown = () => {
    disableTvMode();
  };

  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target || target === document.body) return;
    if (isKeyboardNavMode) {
      setVisualFocus(target, { scroll: true, sound: false, focusDom: false });
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const key = e.key;
    const code = e.keyCode || e.which;

    // 1. TV Back button handling (Hardware Back / Escape / Backspace outside text fields)
    const isHardwareBack =
      key === 'Escape' ||
      key === 'BrowserBack' ||
      key === 'GoBack' ||
      key === 'XF86Back' ||
      code === 4 ||
      code === 10009;

    const activeEl = document.activeElement as HTMLElement | null;
    const inTextInput = isTextInput(activeEl);

    if (isHardwareBack || (key === 'Backspace' && !inTextInput)) {
      if (inTextInput && key === 'Escape') {
        // On Android TV, Escape inside an input exits text editing first, keeping focus visible
        activeEl.blur();
        setVisualFocus(activeEl, { scroll: false, sound: false, focusDom: false });
      }
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('vistuno:tv-back', { cancelable: true }));
      return;
    }

    // 2. Directional D-Pad navigation
    let dir: Direction | null = null;
    if (key === 'ArrowUp' || code === 19 || code === 38) dir = 'up';
    else if (key === 'ArrowDown' || code === 20 || code === 40) dir = 'down';
    else if (key === 'ArrowLeft' || code === 21 || code === 37) dir = 'left';
    else if (key === 'ArrowRight' || code === 22 || code === 39) dir = 'right';

    if (dir) {
      // Allow fullscreen player to intercept Up/Down/Left/Right when player chrome is hidden
      const playerNode = document.querySelector<HTMLElement>('[data-tv-player-capture="true"]');
      if (playerNode) {
        enableTvMode();
        return;
      }

      // Inside a text input: let Left/Right move text cursor unless already at start/end boundary
      if (inTextInput && (dir === 'left' || dir === 'right')) {
        const valLen = activeEl.value?.length || 0;
        const pos = activeEl.selectionStart ?? 0;
        if (dir === 'left' && pos > 0) return;
        if (dir === 'right' && pos < valLen) return;
      }

      enableTvMode();
      e.preventDefault();

      const scope = getActiveScope();
      const candidates = getCandidates(scope);
      if (candidates.length === 0) return;

      const anchor =
        (activeEl && activeEl !== document.body && scope.contains(activeEl) && isElementVisible(activeEl)
          ? activeEl
          : currentFocusedEl && scope.contains(currentFocusedEl) && isElementVisible(currentFocusedEl)
            ? currentFocusedEl
            : null);

      if (!anchor) {
        focusInitialInScope(true);
        return;
      }

      const next = findNextCandidate(anchor, candidates, dir);
      if (next) {
        setVisualFocus(next, { scroll: true, sound: true, focusDom: true });
      }
      return;
    }

    // 3. DPAD_CENTER / OK / Enter activation
    const isSelectKey = key === 'Enter' || key === 'NumpadEnter' || code === 23 || code === 66;
    if (isSelectKey) {
      enableTvMode();
      const scope = getActiveScope();
      const target =
        (activeEl && activeEl !== document.body && scope.contains(activeEl) ? activeEl : currentFocusedEl);

      if (!target || !isElementVisible(target)) {
        e.preventDefault();
        focusInitialInScope(true);
        return;
      }

      // Inside text input: let Enter advance to next field or submit form naturally
      if (isTextInput(target)) {
        if (code === 23) {
          // Android TV DPAD_CENTER on an input focuses & triggers soft keyboard
          target.focus();
          target.click();
        }
        return;
      }

      // Non-native clickable elements (or Android keyCode 23 which browsers don't always map to click)
      if (code === 23 || (target.tagName !== 'BUTTON' && target.tagName !== 'A' && target.tagName !== 'SELECT')) {
        e.preventDefault();
        target.click();
      }
    }
  };

  // Auto-focus whenever a new modal opens or the currently focused node disappears
  let rafId = 0;
  let lastScope: HTMLElement | null = null;
  const observer = new MutationObserver(() => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      const scope = getActiveScope();
      const scopeChanged = scope !== lastScope;
      lastScope = scope;

      const active = document.activeElement as HTMLElement | null;
      const lostFocus =
        !active ||
        active === document.body ||
        !scope.contains(active) ||
        !isElementVisible(active);

      if (scopeChanged || (isKeyboardNavMode && lostFocus)) {
        focusInitialInScope(scopeChanged);
      }
    });
  });

  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('focusin', onFocusIn);

  // Initial focus right after boot (critical for Android TV first-launch screen!)
  const bootTimer = window.setTimeout(() => {
    enableTvMode();
    focusInitialInScope(true);
  }, 140);

  return () => {
    window.clearTimeout(bootTimer);
    if (rafId) window.cancelAnimationFrame(rafId);
    observer.disconnect();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('focusin', onFocusIn);
  };
}
