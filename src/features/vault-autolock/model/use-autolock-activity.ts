import { useEventListener } from '@vueuse/core'

import { call } from '@/shared/api/ipc'
import { useVaultStore } from '@/shared/store/vault'

import { createActivityThrottle } from '../lib/activity-throttle'

/** What counts as the user being here (a finger or a mouse, a key, a wheel). */
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

/**
 * Tells the backend the user is active, at most once per 30 s. The timer that locks runs in Rust
 * (`crates/app/src/autolock.rs`), so a throttled or frozen window cannot hold the lock off or fire it early.
 * Without these reports the idle lock counted from the moment it was set, not from the last touch: the
 * listener went with the old settings shell in T72 and nothing replaced it (owner audit, 01.12).
 * Listeners go away with the scope (`useEventListener`).
 */
export function useAutolockActivity() {
  const vault = useVaultStore()
  const shouldSend = createActivityThrottle(() => Date.now())
  function report() {
    if (vault.locked || !shouldSend()) return
    call('autolock_activity').catch(() => undefined)
  }
  for (const name of ACTIVITY_EVENTS) useEventListener(window, name, report, { passive: true })
}
