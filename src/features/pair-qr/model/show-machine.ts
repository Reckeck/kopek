/** What the showing device is doing, as the spec's «UI states (shower)» lists them. */
export type ShowState =
  | { kind: 'preparing' }
  | { kind: 'showing'; view: PairQrView }
  | { kind: 'peer-connected'; view: PairQrView }
  | { kind: 'expired' }
  | { kind: 'failed'; code: string }

export type ShowEvent =
  | { type: 'started'; view: PairQrView }
  | { type: 'peer-connected' }
  | { type: 'expired' }
  | { type: 'failed'; code: string }
  | { type: 'restart' }

export const INITIAL_SHOW_STATE: ShowState = { kind: 'preparing' }

/** An event that does not fit the state is dropped: a late timer must not undo a connected peer. */
export function showTransition(state: ShowState, event: ShowEvent): ShowState {
  switch (event.type) {
    case 'started':
      return state.kind === 'preparing' ? { kind: 'showing', view: event.view } : state
    case 'peer-connected':
      return state.kind === 'showing' ? { kind: 'peer-connected', view: state.view } : state
    case 'expired':
      return state.kind === 'showing' ? { kind: 'expired' } : state
    case 'failed':
      return state.kind === 'expired' ? state : { kind: 'failed', code: event.code }
    case 'restart':
      return state.kind === 'expired' || state.kind === 'failed' ? INITIAL_SHOW_STATE : state
  }
}
