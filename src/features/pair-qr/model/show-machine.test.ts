import { describe, expect, it } from 'vitest'

import { attemptsLeft, INITIAL_SHOW_STATE, showTransition, type ShowState } from './show-machine'

const view: PairQrView = {
  payload_svg: '<svg/>',
  name: 'Phone',
  short_key: 'ab12 cd34',
  expires_at_ms: 1,
  code: '123456',
}
const showing: ShowState = { kind: 'showing', view, wrong: 0 }

describe('showTransition', () => {
  it('preparing -> showing when the window opens', () => {
    expect(showTransition(INITIAL_SHOW_STATE, { type: 'started', view })).toEqual(showing)
  })

  it('showing -> peer-connected keeps the view; -> expired when the time runs out', () => {
    expect(showTransition(showing, { type: 'peer-connected' })).toEqual({ kind: 'peer-connected', view, wrong: 0 })
    expect(showTransition(showing, { type: 'expired' })).toEqual({ kind: 'expired' })
  })

  it('a late expiry does not undo a connected peer', () => {
    const connected = showTransition(showing, { type: 'peer-connected' })
    expect(showTransition(connected, { type: 'expired' })).toBe(connected)
  })

  it('done ends a showing or connected window', () => {
    expect(showTransition(showing, { type: 'done' })).toEqual({ kind: 'done' })
    expect(showTransition(showTransition(showing, { type: 'peer-connected' }), { type: 'done' })).toEqual({
      kind: 'done',
    })
    expect(showTransition(INITIAL_SHOW_STATE, { type: 'done' })).toBe(INITIAL_SHOW_STATE)
  })

  it('a refused try keeps the window open until the third; expiry is final at once', () => {
    const first = showTransition(showing, { type: 'refused', code: 'SYNC_BAD_CODE' })
    expect(first).toEqual({ kind: 'showing', view, wrong: 1 })
    const connected = showTransition(first, { type: 'peer-connected' })
    const second = showTransition(connected, { type: 'refused', code: 'SYNC_BAD_CODE' })
    expect(second).toEqual({ kind: 'showing', view, wrong: 2 })
    expect(attemptsLeft(2)).toBe(1)
    expect(showTransition(second, { type: 'refused', code: 'SYNC_BAD_CODE' })).toEqual({
      kind: 'failed',
      code: 'SYNC_BAD_CODE',
    })
    expect(showTransition(showing, { type: 'refused', code: 'SYNC_QR_EXPIRED' })).toEqual({ kind: 'expired' })
  })

  it('any live state can fail with a code; an expired window stays expired', () => {
    for (const state of [INITIAL_SHOW_STATE, showing, showTransition(showing, { type: 'peer-connected' })]) {
      expect(showTransition(state, { type: 'failed', code: 'SYNC_BAD_CODE' })).toEqual({
        kind: 'failed',
        code: 'SYNC_BAD_CODE',
      })
    }
    const expired = showTransition(showing, { type: 'expired' })
    expect(showTransition(expired, { type: 'failed', code: 'X' })).toBe(expired)
  })

  it('«Show a new QR» restarts only from expired or failed', () => {
    expect(showTransition({ kind: 'expired' }, { type: 'restart' })).toEqual(INITIAL_SHOW_STATE)
    expect(showTransition({ kind: 'failed', code: 'X' }, { type: 'restart' })).toEqual(INITIAL_SHOW_STATE)
    expect(showTransition(showing, { type: 'restart' })).toBe(showing)
  })
})
