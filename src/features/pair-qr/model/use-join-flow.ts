import { computed, onScopeDispose, ref } from 'vue'

import { call, parseError } from '@/shared/api/ipc'

import { useCameraPort } from './camera-port'
import { SCAN_CANCELLED } from './scan-errors'
import { INITIAL_SCAN_STATE, scanTransition, type ScanEvent } from './scan-machine'

/**
 * The joining device: runs the scan machine and the calls behind it. Scanning and typing are two inputs
 * of one flow, both end in `connect`.
 *
 * Typed code: the backend has no «connect with a typed code» command yet, so the call goes to
 * `pair_code_connect` (mock only) — see the report of task T9/T10 for what Rust must add.
 */
export function useJoinFlow(purpose: PairQrPurpose, onConnected: () => void) {
  const camera = useCameraPort()
  const state = ref(INITIAL_SCAN_STATE)
  let scanning: AbortController | null = null

  const mode = computed(() => {
    if (state.value.kind === 'choose') return null
    return state.value.kind === 'code' || ('via' in state.value && state.value.via === 'code') ? 'code' : 'qr'
  })

  function dispatch(event: ScanEvent) {
    state.value = scanTransition(state.value, event)
  }

  function stopCamera() {
    scanning?.abort()
    scanning = null
  }

  async function watchCamera() {
    stopCamera()
    const own = new AbortController()
    scanning = own
    try {
      const text = await camera.scan(own.signal)
      const target = await call<PairTarget>('pair_qr_scan', { text, purpose })
      dispatch({ type: 'scanned', target })
      if (state.value.kind === 'connecting')
        void finish(call('pair_qr_connect', { input: { token: target.token, password: null } }))
    } catch (raw) {
      if (own.signal.aborted) return
      const { code } = parseError(raw)
      dispatch(code === SCAN_CANCELLED ? { type: 'cancel' } : { type: 'failed', code })
    }
  }

  async function allow() {
    const answer = await camera.requestPermission()
    if (answer !== 'granted') return dispatch({ type: 'refused', permanent: answer === 'permanent' })
    dispatch({ type: 'granted' })
    void watchCamera()
  }

  function openSettings() {
    return camera.openSettings().catch(() => undefined)
  }

  async function finish(request: Promise<unknown>) {
    try {
      await request
      dispatch({ type: 'connected' })
      onConnected()
    } catch (raw) {
      dispatch({ type: 'failed', code: parseError(raw).code })
    }
  }

  function connect(password: string | null, confirmation?: string) {
    const current = state.value
    if (current.kind !== 'confirm-target') return
    stopCamera()
    dispatch({ type: 'confirm' })
    return finish(
      call('pair_qr_connect', { input: { token: current.target.token, password, confirmation: confirmation ?? null } }),
    )
  }

  function submitCode(code: string) {
    dispatch({ type: 'submit-code' })
    return finish(call('pair_code_connect', { purpose, code }))
  }

  function retry() {
    dispatch({ type: 'retry' })
    if (state.value.kind === 'scanning') void watchCamera()
  }

  function send(event: ScanEvent) {
    if (event.type === 'use-code' || event.type === 'cancel') stopCamera()
    dispatch(event)
  }

  onScopeDispose(stopCamera)

  return { state, mode, cameraAvailable: camera.available, send, allow, openSettings, connect, submitCode, retry }
}
