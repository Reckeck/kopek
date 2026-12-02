import { computed, onScopeDispose, ref, watch } from 'vue'

import { call, parseError } from '@/shared/api/ipc'

import { INITIAL_SHOW_STATE, showTransition, type ShowEvent } from './show-machine'
import { useWindowCountdown } from './use-window-countdown'

/**
 * The showing device: opens the pairing window, keeps the shower state, expires it on the deadline and
 * closes the window when the screen goes away or the user cancels. `peerConnected` is for whoever listens
 * to the backend (the entry point, plan task T12).
 */
export function useShowQr(purpose: PairQrPurpose) {
  const state = ref(INITIAL_SHOW_STATE)
  const view = computed(() =>
    state.value.kind === 'showing' || state.value.kind === 'peer-connected' ? state.value.view : null,
  )
  const { left, over } = useWindowCountdown(computed(() => view.value?.expires_at_ms))
  let open = false

  function dispatch(event: ShowEvent) {
    state.value = showTransition(state.value, event)
  }

  async function start() {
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
    await call('pair_qr_cancel').catch(() => undefined)
  }

  watch(over, (isOver) => isOver && dispatch({ type: 'expired' }))
  onScopeDispose(() => void cancel())

  return { state, view, left, start, cancel, peerConnected: () => dispatch({ type: 'peer-connected' }) }
}
