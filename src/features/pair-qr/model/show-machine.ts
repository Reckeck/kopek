/** The wrong tries a window takes before it closes (`CODE_ATTEMPTS` in Rust, shared with the typed code). */
export const SHOW_ATTEMPTS = 3
const EXPIRED_CODE = 'SYNC_QR_EXPIRED'

/** What the showing device is doing, as the spec's «UI states (shower)» lists them. `wrong` counts the refused tries. */
export type ShowState =
  | { kind: 'preparing' }
  | { kind: 'showing'; view: PairQrView; wrong: number }
  | { kind: 'peer-connected'; view: PairQrView; wrong: number }
  | { kind: 'done' }
  | { kind: 'expired' }
  | { kind: 'failed'; code: string }

export type ShowEvent =
  | { type: 'started'; view: PairQrView }
  | { type: 'peer-connected' }
  | { type: 'done' }
  | { type: 'expired' }
  /** The window could not be opened, or the backend gave up: final. */
  | { type: 'failed'; code: string }
  /** The backend refused one try while the window is open: final only after the last try or on expiry. */
  | { type: 'refused'; code: string }
  | { type: 'restart' }

export const INITIAL_SHOW_STATE: ShowState = { kind: 'preparing' }

export const attemptsLeft = (wrong: number) => Math.max(0, SHOW_ATTEMPTS - wrong)

function refuse(state: Extract<ShowState, { view: PairQrView }>, code: string): ShowState {
  if (code === EXPIRED_CODE) return { kind: 'expired' }
  const wrong = state.wrong + 1
  return wrong >= SHOW_ATTEMPTS ? { kind: 'failed', code } : { kind: 'showing', view: state.view, wrong }
}

/** An event that does not fit the state is dropped: a late timer must not undo a connected peer. */
export function showTransition(state: ShowState, event: ShowEvent): ShowState {
  switch (event.type) {
    case 'started':
      return state.kind === 'preparing' ? { kind: 'showing', view: event.view, wrong: 0 } : state
    case 'peer-connected':
      return state.kind === 'showing' ? { ...state, kind: 'peer-connected' } : state
    case 'done':
      return state.kind === 'showing' || state.kind === 'peer-connected' ? { kind: 'done' } : state
    case 'expired':
      return state.kind === 'showing' ? { kind: 'expired' } : state
    case 'refused':
      return state.kind === 'showing' || state.kind === 'peer-connected' ? refuse(state, event.code) : state
    case 'failed':
      return state.kind === 'expired' || state.kind === 'done' ? state : { kind: 'failed', code: event.code }
    case 'restart':
      return state.kind === 'expired' || state.kind === 'failed' ? INITIAL_SHOW_STATE : state
  }
}
