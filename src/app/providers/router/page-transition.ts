import type { Router } from 'vue-router'

import { withViewTransition } from '@/shared/lib/motion'

/**
 * A change of page or tab cross-fades the page area (`withViewTransition`; without it the navigation is what it
 * was). The last guard waits until the old picture is taken, then lets the navigation commit; the transition's
 * update ends when the navigation does. A change of query alone (a filter, a sheet) and the first page do not
 * animate.
 */
export function installPageTransition(router: Router) {
  let settle: (() => void) | null = null
  const finish = () => {
    settle?.()
    settle = null
  }
  router.beforeResolve((to, from) => {
    if (!from.matched.length || to.path === from.path) return
    finish()
    return new Promise<void>((captured) => {
      void withViewTransition(() => {
        captured()
        return new Promise<void>((done) => {
          settle = done
        })
      }, 'page')
    })
  })
  router.afterEach(finish)
  router.onError(finish)
}
