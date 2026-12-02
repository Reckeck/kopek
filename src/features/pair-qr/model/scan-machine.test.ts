import { describe, expect, it } from 'vitest'

import { INITIAL_SCAN_STATE, scanTransition, type ScanEvent, type ScanState } from './scan-machine'

const target: PairTarget = { token: 'tok', name: 'Phone', short_key: 'ab12 cd34', purpose: 'sync' }
const transferTarget: PairTarget = { ...target, purpose: 'transfer' }

function run(events: ScanEvent[], from: ScanState = INITIAL_SCAN_STATE): ScanState {
  return events.reduce(scanTransition, from)
}

const EVERY_STATE: ScanState[] = [
  { kind: 'choose' },
  { kind: 'ask' },
  { kind: 'denied' },
  { kind: 'permanent' },
  { kind: 'scanning' },
  { kind: 'confirm-target', target },
  { kind: 'code' },
  { kind: 'connecting', via: 'qr' },
  { kind: 'connecting', via: 'code' },
  { kind: 'rejected', via: 'qr', code: 'X' },
  { kind: 'rejected', via: 'code', code: 'X' },
]

describe('scanTransition: scanning', () => {
  it('pairing happy path: choose, ask, scanning, connecting, done: no compare and no confirm step', () => {
    expect(run([{ type: 'pick-qr' }]).kind).toBe('ask')
    expect(run([{ type: 'pick-qr' }, { type: 'granted' }]).kind).toBe('scanning')
    const connecting = run([{ type: 'pick-qr' }, { type: 'granted' }, { type: 'scanned', target }])
    expect(connecting).toEqual({ kind: 'connecting', via: 'qr' })
    expect(run([{ type: 'connected' }], connecting)).toEqual(INITIAL_SCAN_STATE)
  })

  it('a vault transfer scan still stops at confirm-target (whom the vault goes to, and its password)', () => {
    const scanned = run([{ type: 'pick-qr' }, { type: 'granted' }, { type: 'scanned', target: transferTarget }])
    expect(scanned).toEqual({ kind: 'confirm-target', target: transferTarget })
    expect(run([{ type: 'confirm' }], scanned)).toEqual({ kind: 'connecting', via: 'qr' })
  })

  it('a refusal is denied, or permanent when the system will not ask again; granting later still works', () => {
    expect(run([{ type: 'pick-qr' }, { type: 'refused', permanent: false }]).kind).toBe('denied')
    expect(run([{ type: 'pick-qr' }, { type: 'refused', permanent: true }]).kind).toBe('permanent')
    expect(run([{ type: 'pick-qr' }, { type: 'refused', permanent: false }, { type: 'granted' }]).kind).toBe('scanning')
  })

  it('a permanent refusal does not turn into scanning by itself (the user must change the setting and pick again)', () => {
    expect(scanTransition({ kind: 'permanent' }, { type: 'granted' }).kind).toBe('permanent')
  })

  it('a scan the backend refuses, or a failed connect, is rejected and «Scan again» returns to scanning', () => {
    const rejectedScan = run([{ type: 'failed', code: 'SYNC_QR_INVALID' }], { kind: 'scanning' })
    expect(rejectedScan).toEqual({ kind: 'rejected', via: 'qr', code: 'SYNC_QR_INVALID' })
    expect(run([{ type: 'retry' }], rejectedScan)).toEqual({ kind: 'scanning' })
    const rejectedConnect = run([{ type: 'failed', code: 'SYNC_QR_UNREACHABLE' }], { kind: 'connecting', via: 'qr' })
    expect(rejectedConnect.kind).toBe('rejected')
  })

  it('late answers are dropped: a scan after Cancel changes nothing', () => {
    expect(run([{ type: 'scanned', target }])).toEqual(INITIAL_SCAN_STATE)
    expect(run([{ type: 'confirm' }])).toEqual(INITIAL_SCAN_STATE)
  })

  it('Cancel goes back to the two cards from the camera states', () => {
    for (const state of EVERY_STATE) expect(scanTransition(state, { type: 'cancel' })).toEqual(INITIAL_SCAN_STATE)
  })
})

describe('scanTransition: typing', () => {
  it('«Type the code instead» is reachable from every state', () => {
    for (const state of EVERY_STATE) expect(scanTransition(state, { type: 'use-code' })).toEqual({ kind: 'code' })
  })

  it('typing ends in the same connecting and rejected steps; retry returns to the field', () => {
    const connecting = run([{ type: 'use-code' }, { type: 'submit-code' }])
    expect(connecting).toEqual({ kind: 'connecting', via: 'code' })
    const rejected = run([{ type: 'failed', code: 'SYNC_BAD_CODE' }], connecting)
    expect(rejected).toEqual({ kind: 'rejected', via: 'code', code: 'SYNC_BAD_CODE' })
    expect(run([{ type: 'retry' }], rejected)).toEqual({ kind: 'code' })
    expect(run([{ type: 'connected' }], connecting)).toEqual(INITIAL_SCAN_STATE)
  })

  it('a code cannot be submitted from the camera states', () => {
    expect(scanTransition({ kind: 'scanning' }, { type: 'submit-code' })).toEqual({ kind: 'scanning' })
  })
})
