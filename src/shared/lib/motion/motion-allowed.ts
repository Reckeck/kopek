/**
 * Whether decoration may move at all: the system did not ask for less motion and nobody switched it off on the
 * root (`data-motion="off"`, the browser checks).
 */
export function motionAllowed(): boolean {
  if (typeof document === 'undefined') return false
  if (document.documentElement.dataset.motion === 'off') return false
  return !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Whether a view transition may run. The Linux window (WebKitGTK, `data-engine` from index.html) stays out: on
 * Wayland it repaints whole when an animated layer appears (styles.css), and a view transition is exactly that.
 */
export function viewTransitionsAllowed(): boolean {
  if (!motionAllowed()) return false
  if (document.documentElement.dataset.engine === 'webkitgtk') return false
  return typeof document.startViewTransition === 'function'
}
