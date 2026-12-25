import { computed, onScopeDispose, ref, watch } from 'vue'

import { call, parseError } from '@/shared/api/ipc'
import { useBackendEvent } from '@/shared/api/use-backend-event'

import { INITIAL_SHOW_STATE, showTransition, type ShowEvent } from './show-machine'
import { useWindowCountdown } from './use-window-countdown'

/**
 * The showing device: opens the pairing window, keeps the shower state, expires it on the deadline and
 * closes the window when the screen goes away or the user cancels. Follows the backend's `pair-qr-state`:
 * a peer connected, the pairing done (`onDone`), a try refused (the window stays until expiry or the third try).
 */
export function useShowQr(purpose: PairQrPurpose, onDone: () => void = () => undefined) {
  const state = ref(INITIAL_SHOW_STATE)
  const view = computed(() =>
    state.value.kind === 'showing' || state.value.kind === 'peer-connected' ? state.value.view : null,
  )
  const wrong = computed(() => (view.value && 'wrong' in state.value ? state.value.wrong : 0))
  const { left, over } = useWindowCountdown(computed(() => view.value?.expires_at_ms))
  let open = false

  function dispatch(event: ShowEvent) {
    state.value = showTransition(state.value, event)
  }

  async function start() {
    await cancel()
    dispatch({ type: 'restart' })
    try {
      const opened = await call<PairQrView>('pair_qr_start', { purpose })
      open = true
      dispatch({ type: 'started', view: opened })
    } catch (raw) {
      dispatch({ type: 'failed', code: parseError(raw).code })
    }
  }

  async function cancel() {
    if (!open) return
    open = false
    await call('pair_qr_cancel', { purpose }).catch(() => undefined)
  }

  useBackendEvent<PairQrStateEvent>('pair-qr-state', (event) => {
    if (event.purpose !== purpose) return
    if (event.state === 'peer-connected') return dispatch({ type: 'peer-connected' })
    if (event.state === 'failed') return dispatch({ type: 'refused', code: event.error_code ?? 'SYNC_BAD_CODE' })
    dispatch({ type: 'done' })
    if (state.value.kind === 'done') {
      open = false
      onDone()
    }
  })

  watch(over, (isOver) => isOver && dispatch({ type: 'expired' }))
  onScopeDispose(() => void cancel())

  return { state, view, wrong, left, start, cancel }
}
