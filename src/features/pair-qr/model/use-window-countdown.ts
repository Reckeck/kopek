import { computed, onScopeDispose, ref, type Ref } from 'vue'

const TICK_MS = 1000

/** The time left of the pairing window as `4:52`, and whether it has run out; from the backend's own deadline. */
export function useWindowCountdown(expiresMs: Ref<number | null | undefined>) {
  const now = ref(Date.now())
  const timer = window.setInterval(() => {
    now.value = Date.now()
  }, TICK_MS)
  onScopeDispose(() => window.clearInterval(timer))

  const seconds = computed(() =>
    expiresMs.value == null ? null : Math.max(0, Math.ceil((expiresMs.value - now.value) / TICK_MS)),
  )
  const left = computed(() =>
    seconds.value == null ? null : `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`,
  )
  return { left, over: computed(() => seconds.value === 0) }
}
