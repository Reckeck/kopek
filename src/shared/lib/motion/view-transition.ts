import { nextTick } from 'vue'

import { viewTransitionsAllowed } from './motion-allowed'

/** What changes: the page area (a route or a tab) or the detail panel (opens, closes, shows another item). */
export type ViewTransitionKind = 'page' | 'panel'

let running = false

/**
 * Run a state change as a view transition: the old picture of the named area cross-fades into the new one. `update`
 * changes the state; the DOM is patched before the new picture is taken. Without the API, with motion reduced, on
 * a closed engine gate or while another transition runs (skipped, not queued) the update simply runs, as it did
 * before there was any motion. The root carries `data-vt` meanwhile: styles.css names the area only then, so an
 * idle page pays nothing for it. Resolves once the update is in the DOM.
 */
export async function withViewTransition(
  update: () => void | Promise<void>,
  kind: ViewTransitionKind = 'page',
): Promise<void> {
  if (running || !viewTransitionsAllowed()) {
    await update()
    return
  }
  const root = document.documentElement
  running = true
  root.dataset.vt = kind
  const release = () => {
    running = false
    delete root.dataset.vt
  }
  let transition: ViewTransition
  try {
    transition = document.startViewTransition(async () => {
      await update()
      await nextTick()
    })
  } catch {
    release()
    await update()
    return
  }
  // A skipped transition (two areas of one name, a hidden window) rejects `ready`; the update still ran.
  transition.ready.catch(() => {})
  void transition.finished.then(release, release)
  await transition.updateCallbackDone
}
