export type ScanWay = 'qr' | 'code'

/**
 * The joining device's block: two ways in (scan the QR, type the code) that end in the same
 * `connecting` -> `rejected` steps, so one machine holds both. `use-code` is legal from every state:
 * the user is never stuck on the camera. A scan that pairs devices (`sync`) goes straight to
 * `connecting`: like a typed code it needs no compare screen and no tap (ADR 01, D5 superseded). Only a
 * vault transfer stops at `confirm-target`, to ask the vault password and show whom the vault goes to.
 */
export type ScanState =
  | { kind: 'choose' }
  | { kind: 'ask' }
  | { kind: 'denied' }
  | { kind: 'permanent' }
  | { kind: 'scanning' }
  | { kind: 'confirm-target'; target: PairTarget }
  | { kind: 'code' }
  | { kind: 'connecting'; via: ScanWay }
  | { kind: 'rejected'; via: ScanWay; code: string }

export type ScanEvent =
  | { type: 'pick-qr' }
  | { type: 'use-code' }
  | { type: 'granted' }
  | { type: 'refused'; permanent: boolean }
  | { type: 'scanned'; target: PairTarget }
  | { type: 'confirm' }
  | { type: 'submit-code' }
  | { type: 'connected' }
  | { type: 'failed'; code: string }
  | { type: 'retry' }
  | { type: 'cancel' }

export const INITIAL_SCAN_STATE: ScanState = { kind: 'choose' }

/** An event that does not fit the state is dropped (a late camera answer after Cancel changes nothing). */
export function scanTransition(state: ScanState, event: ScanEvent): ScanState {
  switch (event.type) {
    case 'use-code':
      return { kind: 'code' }
    case 'pick-qr':
      return { kind: 'ask' }
    case 'cancel':
      return INITIAL_SCAN_STATE
    case 'granted':
      return state.kind === 'ask' || state.kind === 'denied' ? { kind: 'scanning' } : state
    case 'refused':
      return state.kind === 'ask' || state.kind === 'denied'
        ? { kind: event.permanent ? 'permanent' : 'denied' }
        : state
    case 'scanned':
      if (state.kind !== 'scanning') return state
      return event.target.purpose === 'sync'
        ? { kind: 'connecting', via: 'qr' }
        : { kind: 'confirm-target', target: event.target }
    case 'confirm':
      return state.kind === 'confirm-target' ? { kind: 'connecting', via: 'qr' } : state
    case 'submit-code':
      return state.kind === 'code' ? { kind: 'connecting', via: 'code' } : state
    case 'connected':
      return state.kind === 'connecting' ? INITIAL_SCAN_STATE : state
    case 'failed':
      if (state.kind === 'connecting') return { kind: 'rejected', via: state.via, code: event.code }
      return state.kind === 'scanning' ? { kind: 'rejected', via: 'qr', code: event.code } : state
    case 'retry':
      if (state.kind !== 'rejected') return state
      return state.via === 'qr' ? { kind: 'scanning' } : { kind: 'code' }
  }
}
