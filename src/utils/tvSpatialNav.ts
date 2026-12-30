import { playSfx } from './sfxEngine';
import {
  formatCapturedKeyLabel,
  isRemoteCaptureMode,
  loadRemoteControlConfig,
  resolveRemoteAction,
} from '../config/remoteControl';

/**
 * VISTUNO 10-Foot Smart TV Zone-Aware Spatial Navigation Engine (v2)
 *
 * Inspired by Google Android TV Leanback & TiviMate's effortless remote flow:
 * - Explicit structural zones (`data-tv-zone="nav" | "categories" | "content"`) so pressing
 *   Left/Right at zone edges ALWAYS jumps cleanly between:
 *     [Side Nav Rail]  <--->  [Categories Column]  <--->  [Content Grid / Rails]
 * - Remembers last focused element per zone and restores focus to the exact trigger card
 *   when closing a fullscreen detail screen or modal!
 * - Predictable TV Back hierarchy:
 *     1) Close active modal/detail/player -> restore previous card focus
 *     2) From `content` -> jump to `categories` (if present) or `nav`
 *     3) From `categories` -> jump to `nav` (expands side rail cleanly!)
 *     4) From `nav` -> let App navigate back to Home
 * - Seamless <input> editing on Android TV (Up/Down escape input, Left/Right escape at text boundaries).
 */

type Direction = 'up' | 'down' | 'left' | 'right';
type TvZone = 'nav' | 'categories' | 'content';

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
let activeCleanup: (() => void) | null = null;
let lastRepeatNavTs = 0;
const lastFocusedByZone = new Map<TvZone, HTMLElement>();
const modalReturnStack: HTMLElement[] = [];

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
  if (el.closest('[aria-hidden="true"]')) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  // 120fps fast path: skip synchronous getComputedStyle() when element has an active layout box
  if (el.offsetParent !== null) {
    return true;
  }
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
    return false;
  }
  if (style.opacity !== '1' && parseFloat(style.opacity) < 0.05) {
    return false;
  }
  return true;
}

function getZoneOf(el: HTMLElement | null): TvZone | null {
  if (!el) return null;
  const zoneNode = el.closest<HTMLElement>('[data-tv-zone]');
  const z = zoneNode?.dataset.tvZone;
  if (z === 'nav' || z === 'categories' || z === 'content') return z;
  return null;
}

function getZoneContainer(scope: HTMLElement, zone: TvZone): HTMLElement | null {
  const nodes = Array.from(scope.querySelectorAll<HTMLElement>(`[data-tv-zone="${zone}"]`));
  for (const n of nodes) {
    const r = n.getBoundingClientRect();
    const s = window.getComputedStyle(n);
    if (r.width > 10 && r.height > 10 && s.display !== 'none' && s.visibility !== 'hidden') {
      return n;
    }
  }
  return null;
}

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

function getCandidates(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isElementVisible);
}

function setVisualFocus(
  el: HTMLElement | null,
  opts: { scroll?: boolean; instantScroll?: boolean; sound?: boolean; focusDom?: boolean } = {}
) {
  const { scroll = true, instantScroll = false, sound = false, focusDom = true } = opts;
  if (currentFocusedEl && currentFocusedEl !== el) {
    currentFocusedEl.removeAttribute('data-focused');
  }
  currentFocusedEl = el;

  if (!el) return;

  const zone = getZoneOf(el);
  if (zone) {
    lastFocusedByZone.set(zone, el);
  }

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
      // Instant frame-locked scroll on D-Pad prevents sluggish 350ms browser smooth-scroll fights at 120Hz
      el.scrollIntoView({
        behavior: instantScroll ? 'auto' : 'auto',
        block: 'nearest',
        inline: 'nearest',
      });
    } catch {
      el.scrollIntoView();
    }
  }

  if (sound) {
    playSfx('focus');
  }
}

function focusZone(scope: HTMLElement, zone: TvZone, sound = true): boolean {
  const container = getZoneContainer(scope, zone);
  if (!container) return false;

  // For `content`, ALWAYS restore the exact last focused card first so entering/leaving the menu NEVER resets scroll!
  if (zone === 'content') {
    const rememberedContent = lastFocusedByZone.get('content');
    if (rememberedContent && container.contains(rememberedContent) && isElementVisible(rememberedContent)) {
      setVisualFocus(rememberedContent, { scroll: false, sound, focusDom: true });
      return true;
    }
  }

  // 1. Prefer explicitly marked active item inside `nav` or `categories`
  const activeMarked = container.querySelector<HTMLElement>('[data-tv-active="true"]');
  if (activeMarked && isElementVisible(activeMarked)) {
    setVisualFocus(activeMarked, { scroll: zone !== 'nav', sound, focusDom: true });
    return true;
  }

  // 2. Otherwise prefer remembered element in that zone
  const remembered = lastFocusedByZone.get(zone);
  if (remembered && container.contains(remembered) && isElementVisible(remembered)) {
    setVisualFocus(remembered, { scroll: zone !== 'nav', sound, focusDom: true });
    return true;
  }

  // 3. Otherwise autofocus or first visible candidate in the zone
  const auto = container.querySelector<HTMLElement>('[data-tv-autofocus="true"]');
  if (auto && isElementVisible(auto)) {
    setVisualFocus(auto, { scroll: zone !== 'nav', sound, focusDom: true });
    return true;
  }

  const cands = getCandidates(container);
  if (cands.length > 0) {
    setVisualFocus(cands[0], { scroll: zone !== 'nav', sound, focusDom: true });
    return true;
  }
  return false;
}

function getHorizontalRail(el: HTMLElement | null): HTMLElement | null {
  if (!el) return null;
  return el.closest<HTMLElement>('[data-tv-rail="horizontal"]');
}

function scrollRailItemIntoView(rail: HTMLElement, el: HTMLElement, idx: number, total: number): void {
  // Always ensure the rail itself is visible vertically first
  try {
    rail.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
  } catch {
    // ignore
  }

  if (idx === 0) {
    rail.scrollLeft = 0;
    return;
  }
  if (idx === total - 1) {
    rail.scrollLeft = Math.max(0, rail.scrollWidth - rail.clientWidth);
    return;
  }

  const railRect = rail.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const pad = 28;

  if (elRect.right > railRect.right - pad) {
    rail.scrollLeft += elRect.right - (railRect.right - pad);
  } else if (elRect.left < railRect.left + pad) {
    rail.scrollLeft -= railRect.left + pad - elRect.left;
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

  const vh = window.innerHeight || 720;
  for (const cand of candidates) {
    if (cand === current) continue;
    const r = cand.getBoundingClientRect();
    if (r.bottom < -380 || r.top > vh + 380) continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    const dx = x - cx;
    const dy = y - cy;

    let primary = 0;
    let secondary = 0;
    let hasOverlap = false;

    if (dir === 'right') {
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

    const secondaryWeight = hasOverlap ? 0.5 : 2.8;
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

  // On main screen (no modal), prefer focusing main content first over the side rail
  if (scope === document.body) {
    if (focusZone(scope, 'content', false)) return;
    if (focusZone(scope, 'categories', false)) return;
    if (focusZone(scope, 'nav', false)) return;
  }

  const candidates = getCandidates(scope);
  if (candidates.length > 0) {
    setVisualFocus(candidates[0], { scroll: false, sound: false, focusDom: true });
  }
}

export function initTvSpatialNavigation(): () => void {
  if (typeof window === 'undefined') return () => {};
  // Singleton guard: prevent duplicate listeners under StrictMode or HMR
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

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

  const handleTvBackAction = () => {
    // First give open modals/player/views a chance to close cleanly
    const backEv = new CustomEvent('vistuno:tv-back', { cancelable: true });
    window.dispatchEvent(backEv);
    if (backEv.defaultPrevented) return;

    // If no modal handled Back, step backward across TV zones (content -> categories -> nav)
    const scope = getActiveScope();
    if (scope === document.body) {
      enableTvMode();
      const activeEl = document.activeElement as HTMLElement | null;
      const zone = getZoneOf(activeEl || currentFocusedEl);
      if (zone === 'content') {
        if (focusZone(scope, 'categories', true) || focusZone(scope, 'nav', true)) {
          playSfx('back');
          return;
        }
      } else if (zone === 'categories') {
        if (focusZone(scope, 'nav', true)) {
          playSfx('back');
          return;
        }
      }
    }
  };

  (window as unknown as { __vistunoHandleTvBack?: () => void }).__vistunoHandleTvBack = handleTvBackAction;

  // Press-and-Hold ("Clique e Segure OK / Enter") state
  let holdTarget: HTMLElement | null = null;
  let holdTimer: number | null = null;
  let holdVisualTimer: number | null = null;
  let holdTriggered = false;

  const cancelHoldState = () => {
    if (holdTimer !== null) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (holdVisualTimer !== null) {
      window.clearTimeout(holdVisualTimer);
      holdVisualTimer = null;
    }
    window.dispatchEvent(new CustomEvent('vistuno:hold-progress', { detail: { active: false, durationMs: 0 } }));
  };

  const emitTelemetry = (e: KeyboardEvent, action: string | null, kind: 'press' | 'longpress' = 'press') => {
    window.dispatchEvent(
      new CustomEvent('vistuno:remote-telemetry', {
        detail: {
          key: e.key || '',
          code: e.code || '',
          keyCode: e.keyCode || e.which || 0,
          label: formatCapturedKeyLabel(e),
          action,
          kind,
          ts: Date.now(),
        },
      })
    );
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Pause navigation while user is recording a custom remote button in Settings
    if (isRemoteCaptureMode()) return;

    const key = e.key;
    const code = e.keyCode || e.which;
    const activeEl = document.activeElement as HTMLElement | null;
    const inTextInput = isTextInput(activeEl);
    const remoteConfig = loadRemoteControlConfig();
    const action = resolveRemoteAction(e, inTextInput, remoteConfig);

    if (!e.repeat) {
      emitTelemetry(e, action, 'press');
    }

    // 1. Hardware Back / Escape / Backspace (outside text fields) or remapped Back
    if (action === 'back') {
      cancelHoldState();
      holdTarget = null;
      holdTriggered = false;
      if (inTextInput && key === 'Escape') {
        activeEl.blur();
        setVisualFocus(activeEl, { scroll: false, sound: false, focusDom: false });
      }
      e.preventDefault();
      e.stopPropagation();
      handleTvBackAction();
      return;
    }

    // 2. Directional D-Pad Navigation (Standard or Remapped)
    let dir: Direction | null = null;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      dir = action;
    }

    if (dir) {
      cancelHoldState();
      holdTarget = null;
      holdTriggered = false;

      const playerNode = document.querySelector<HTMLElement>('[data-tv-player-capture="true"]');
      if (playerNode) {
        enableTvMode();
        return;
      }

      if (inTextInput && (dir === 'left' || dir === 'right')) {
        const valLen = activeEl.value?.length || 0;
        const pos = activeEl.selectionStart ?? 0;
        if (dir === 'left' && pos > 0) return;
        if (dir === 'right' && pos < valLen) return;
      }

      enableTvMode();
      e.preventDefault();
      e.stopPropagation();

      // High-refresh 120Hz cadence (~18 steps/sec when held) — crisp, instant & zero queue lag!
      const isRepeat = Boolean(e.repeat);
      if (isRepeat) {
        const nowTs = performance.now();
        if (nowTs - lastRepeatNavTs < 55) {
          return;
        }
        lastRepeatNavTs = nowTs;
      }

      const scope = getActiveScope();
      const anchor =
        activeEl && activeEl !== document.body && scope.contains(activeEl) && isElementVisible(activeEl)
          ? activeEl
          : currentFocusedEl && scope.contains(currentFocusedEl) && isElementVisible(currentFocusedEl)
            ? currentFocusedEl
            : null;

      if (!anchor) {
        focusInitialInScope(true);
        return;
      }

      const currentZone = scope === document.body ? getZoneOf(anchor) : null;
      const horizontalRail = getHorizontalRail(anchor);

      // Infinite-loop Hero Carousel Pager: Left/Right cycles slides endlessly without ever jumping down!
      const heroPager = anchor.closest<HTMLElement>('[data-tv-hero-pager="true"]');
      if (heroPager && (dir === 'right' || dir === 'left')) {
        playSfx('focus');
        heroPager.dispatchEvent(
          new CustomEvent('vistuno:hero-step', {
            bubbles: true,
            detail: { dir: dir === 'right' ? 'next' : 'prev' },
          })
        );
        return;
      }

      // Detect whether the navigation dock is horizontal (Top Dock) or vertical (Side Rail)
      const navContainer = scope === document.body ? getZoneContainer(scope, 'nav') : null;
      const navRect = navContainer?.getBoundingClientRect();
      const isHorizontalNav = Boolean(navRect && navRect.width > navRect.height * 1.4);

      // Deterministic Leanback Horizontal Rail Traversal:
      // Left/Right inside a horizontal rail ALWAYS walks strictly through siblings in DOM order
      // all the way from card #0 to the very last card — NEVER jumping diagonally to another row!
      if (horizontalRail && (dir === 'right' || dir === 'left')) {
        const railItems = getCandidates(horizontalRail);
        const idx = railItems.indexOf(anchor);
        if (idx !== -1) {
          if (dir === 'right') {
            if (idx < railItems.length - 1) {
              const nextCard = railItems[idx + 1];
              scrollRailItemIntoView(horizontalRail, nextCard, idx + 1, railItems.length);
              setVisualFocus(nextCard, {
                scroll: false,
                instantScroll: true,
                sound: true,
                focusDom: true,
              });
            }
            // At the very last card of the rail, stay cleanly on it instead of jumping to another row
            return;
          } else {
            if (idx > 0) {
              const prevCard = railItems[idx - 1];
              scrollRailItemIntoView(horizontalRail, prevCard, idx - 1, railItems.length);
              setVisualFocus(prevCard, {
                scroll: false,
                instantScroll: true,
                sound: true,
                focusDom: true,
              });
              return;
            }
            // At index 0 of the rail: allow exiting left only to categories or vertical side nav
            if (scope === document.body && currentZone === 'content') {
              const openCatEv = new CustomEvent('vistuno:open-categories', { cancelable: true });
              window.dispatchEvent(openCatEv);
              if (openCatEv.defaultPrevented) {
                playSfx('focus');
                return;
              }
              if (focusZone(scope, 'categories', true)) return;
              if (!isHorizontalNav && focusZone(scope, 'nav', true)) return;
            }
            return;
          }
        }
      }

      // Zone-aware navigation on main screens (guarantees effortless Left/Right jumping between Nav <-> Categories <-> Content!)
      if (currentZone) {
        const zoneContainer = getZoneContainer(scope, currentZone);
        if (zoneContainer) {
          let sameZoneCandidates = getCandidates(zoneContainer);
          // When moving Up/Down out of a horizontal rail, exclude siblings of the SAME rail
          // and prioritize cards currently visible inside the horizontal viewport.
          if (horizontalRail && (dir === 'up' || dir === 'down')) {
            sameZoneCandidates = sameZoneCandidates.filter((cand) => {
              if (cand.closest('[data-tv-rail="horizontal"]') === horizontalRail) return false;
              const r = cand.getBoundingClientRect();
              return r.right > 4 && r.left < window.innerWidth - 4;
            });
          }
          const sameZoneNext = findNextCandidate(anchor, sameZoneCandidates, dir);
          if (sameZoneNext) {
            setVisualFocus(sameZoneNext, {
              scroll: currentZone !== 'nav',
              instantScroll: isRepeat,
              sound: true,
              focusDom: true,
            });
            return;
          }

          // Reached boundary of current zone -> jump deterministically to adjacent zone!
          if (dir === 'left') {
            if (currentZone === 'content') {
              // Give views with collapsible categories (Movies/Series) a chance to slide open Categories first!
              const openCatEv = new CustomEvent('vistuno:open-categories', { cancelable: true });
              window.dispatchEvent(openCatEv);
              if (openCatEv.defaultPrevented) {
                playSfx('focus');
                return;
              }
              if (focusZone(scope, 'categories', true)) return;
              if (!isHorizontalNav && focusZone(scope, 'nav', true)) return;
            } else if (currentZone === 'categories') {
              if (!isHorizontalNav && focusZone(scope, 'nav', true)) return;
            }
          } else if (dir === 'right') {
            if (currentZone === 'nav' && !isHorizontalNav) {
              if (focusZone(scope, 'categories', true)) return;
              if (focusZone(scope, 'content', true)) return;
            } else if (currentZone === 'categories') {
              if (focusZone(scope, 'content', true)) return;
            }
          } else if (dir === 'up') {
            if (isHorizontalNav && (currentZone === 'content' || currentZone === 'categories')) {
              if (focusZone(scope, 'nav', true)) return;
            }
            return;
          } else if (dir === 'down') {
            if (isHorizontalNav && currentZone === 'nav') {
              if (focusZone(scope, 'content', true)) return;
              if (focusZone(scope, 'categories', true)) return;
            }
            return;
          }
        }
      }

      // Fallback full-scope geometric navigation (used inside modals and flat screens)
      const candidates = getCandidates(scope);
      const next = findNextCandidate(anchor, candidates, dir);
      if (next) {
        setVisualFocus(next, { scroll: true, instantScroll: isRepeat, sound: true, focusDom: true });
      }
      return;
    }

    // 3. Instant Context Menu / Options button (Menu 82, Info 165/457, ContextMenu, Tecla M or custom mapping)
    if (action === 'contextMenu' && !e.repeat) {
      const scope = getActiveScope();
      const target =
        activeEl && activeEl !== document.body && scope.contains(activeEl) ? activeEl : currentFocusedEl;
      const longPressEl = target?.closest<HTMLElement>('[data-tv-longpress="true"]');
      if (longPressEl && isElementVisible(longPressEl)) {
        e.preventDefault();
        e.stopPropagation();
        playSfx('select');
        emitTelemetry(e, 'contextMenu', 'longpress');
        longPressEl.dispatchEvent(new CustomEvent('vistuno:tv-longpress', { bubbles: true }));
        return;
      }
    }

    // 4. Global Remote Shortcuts (Home, Search, Favorites, Channel +/-)
    if (
      (action === 'home' ||
        action === 'search' ||
        action === 'favorites' ||
        action === 'channelUp' ||
        action === 'channelDown') &&
      !e.repeat
    ) {
      const ev = new CustomEvent('vistuno:remote-action', {
        detail: { action },
        cancelable: true,
      });
      window.dispatchEvent(ev);
      if (ev.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    // 5. DPAD_CENTER / OK / Enter activation — WITH Press-and-Hold ("Clique e Segure") support!
    if (action === 'ok') {
      enableTvMode();
      const scope = getActiveScope();
      const target =
        activeEl && activeEl !== document.body && scope.contains(activeEl) ? activeEl : currentFocusedEl;

      if (!target || !isElementVisible(target)) {
        e.preventDefault();
        focusInitialInScope(true);
        return;
      }

      if (isTextInput(target)) {
        if (code === 23) {
          target.focus();
          target.click();
        }
        return;
      }

      const longPressEl = remoteConfig.enableLongPress
        ? target.closest<HTMLElement>('[data-tv-longpress="true"]')
        : null;

      if (longPressEl) {
        // Intercept native Enter click so we can cleanly distinguish Short Press vs Long Press!
        e.preventDefault();
        e.stopPropagation();

        if (e.repeat) {
          return;
        }

        cancelHoldState();
        holdTarget = longPressEl;
        holdTriggered = false;
        const holdMs = remoteConfig.longPressDurationMs || 1500;
        const visualDelay = Math.min(180, Math.floor(holdMs * 0.25));

        holdVisualTimer = window.setTimeout(() => {
          holdVisualTimer = null;
          if (holdTarget === longPressEl && !holdTriggered) {
            const r = longPressEl.getBoundingClientRect();
            window.dispatchEvent(
              new CustomEvent('vistuno:hold-progress', {
                detail: {
                  active: true,
                  durationMs: Math.max(250, holdMs - visualDelay),
                  rect: {
                    top: r.top,
                    left: r.left,
                    right: r.right,
                    bottom: r.bottom,
                    width: r.width,
                    height: r.height,
                  },
                },
              })
            );
          }
        }, visualDelay);

        holdTimer = window.setTimeout(() => {
          holdTimer = null;
          if (holdTarget === longPressEl) {
            holdTriggered = true;
            cancelHoldState();
            playSfx('select');
            emitTelemetry(e, 'ok', 'longpress');
            longPressEl.dispatchEvent(new CustomEvent('vistuno:tv-longpress', { bubbles: true }));
          }
        }, holdMs);
        return;
      }

      if (e.repeat) return;

      if (code === 23 || (target.tagName !== 'BUTTON' && target.tagName !== 'A' && target.tagName !== 'SELECT')) {
        e.preventDefault();
        target.click();
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (isRemoteCaptureMode()) return;
    if (!holdTarget) return;

    const activeEl = document.activeElement as HTMLElement | null;
    const action = resolveRemoteAction(e, isTextInput(activeEl));
    if (action !== 'ok') return;

    e.preventDefault();
    e.stopPropagation();

    const target = holdTarget;
    const wasLongPress = holdTriggered;
    cancelHoldState();
    holdTarget = null;
    holdTriggered = false;

    if (!wasLongPress && target.isConnected && isElementVisible(target)) {
      target.click();
    }
  };

  const onWindowBlur = () => {
    cancelHoldState();
    holdTarget = null;
    holdTriggered = false;
  };

  // Track modal open/close transitions so closing a modal restores focus to the exact trigger card!
  // Optimized for Android TV WebView: skip full DOM scans when focus is already valid and no modal element mutated.
  let rafId = 0;
  let lastScope: HTMLElement = document.body;
  const observer = new MutationObserver((mutations) => {
    if (rafId) return;
    const active = document.activeElement as HTMLElement | null;
    const hasValidFocus =
      Boolean(active && active !== document.body && active.isConnected && lastScope.contains(active));
    if (hasValidFocus && lastScope === document.body) {
      let maybeModalChange = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.addedNodes.length > 0 || m.removedNodes.length > 0) {
          for (let j = 0; j < m.addedNodes.length; j++) {
            const node = m.addedNodes[j];
            if (node instanceof HTMLElement && (node.dataset?.tvScope === 'modal' || node.getAttribute('role') === 'dialog' || node.querySelector?.('[data-tv-scope="modal"], [role="dialog"]'))) {
              maybeModalChange = true;
              break;
            }
          }
          if (maybeModalChange) break;
        }
      }
      if (!maybeModalChange) return;
    }
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      const scope = getActiveScope();
      const scopeChanged = scope !== lastScope;

      if (scopeChanged) {
        const enteredModal = scope !== document.body && lastScope === document.body;
        const exitedModal = scope === document.body && lastScope !== document.body;

        if (enteredModal && currentFocusedEl && currentFocusedEl.isConnected) {
          modalReturnStack.push(currentFocusedEl);
        }

        lastScope = scope;

        if (exitedModal) {
          const prevEl = modalReturnStack.pop();
          if (prevEl && prevEl.isConnected && isElementVisible(prevEl)) {
            setVisualFocus(prevEl, { scroll: true, sound: false, focusDom: true });
            return;
          }
        }

        focusInitialInScope(true);
        return;
      }

      const active = document.activeElement as HTMLElement | null;
      const lostFocus =
        !active || active === document.body || !scope.contains(active) || !isElementVisible(active);

      if (isKeyboardNavMode && lostFocus) {
        focusInitialInScope(true);
      }
    });
  });

  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('focusin', onFocusIn);

  const bootTimer = window.setTimeout(() => {
    enableTvMode();
    focusInitialInScope(true);
  }, 140);

  const cleanup = () => {
    cancelHoldState();
    window.clearTimeout(bootTimer);
    if (rafId) window.cancelAnimationFrame(rafId);
    observer.disconnect();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('focusin', onFocusIn);
    delete (window as unknown as { __vistunoHandleTvBack?: () => void }).__vistunoHandleTvBack;
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
  };
  activeCleanup = cleanup;
  return cleanup;
}
