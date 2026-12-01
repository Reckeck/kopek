/** The window tells the backend about activity at most this often; the idle timer itself runs in Rust. */
export const ACTIVITY_INTERVAL_MS = 30_000

/**
 * Whether an activity should be sent now: the first one, then one per interval.
 * `now` is injected so the rule is tested on a fake clock.
 */
export function createActivityThrottle(now: () => number, interval = ACTIVITY_INTERVAL_MS): () => boolean {
  let last: number | null = null
  return () => {
    const current = now()
    // A clock that went backwards sends too: better one extra call than a lock under a working user.
    if (last !== null && current >= last && current - last < interval) return false
    last = current
    return true
  }
}
