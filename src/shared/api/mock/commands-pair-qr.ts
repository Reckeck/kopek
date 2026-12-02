/**
 * Commands: pairing by QR (`crate::sync::qr_session` in Rust). The picture is
 * a fixed fake, never a real code; the scripted device behind a scanned
 * `kopek-pair:1:` string is «Сочный Апельсин», the vault password is `secret`.
 */

import { emitMock } from '../mock-bus'
import { resolve } from './core'
import type { MockCommands } from './core'
import { spendConfirmation } from './commands-security-biometric'
import { pairMockPeer } from './commands-sync'

const FAKE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="256" height="256">' +
  '<rect width="8" height="8" fill="#fff"/>' +
  '<path d="M1 1h3v3H1zM5 1h2v2H5zM1 5h2v2H1zM4 4h1v1H4zM6 5h1v2H6z" fill="#000"/></svg>'

const TYPED_CODE = '482913'
const SHORT_KEY = 'ab12 cd34'
const SCHEME = /^kopek-pair:1:([ts]):/
const WINDOW_MS = 300_000

/**
 * What the other device does to a shown window, for e2e: `__mockPairQrState('peer-connected' | 'done' | 'failed',
 * code?)` pushes the backend's `pair-qr-state` (a `done` also pairs the scripted phone, as the real window does).
 */
function emitState(state: PairQrState, errorCode: string | null = null, purpose: PairQrPurpose = 'sync') {
  if (state === 'done' && purpose === 'sync') pairMockPeer()
  emitMock('pair-qr-state', { purpose, state, error_code: errorCode } satisfies PairQrStateEvent)
}
;(globalThis as { __mockPairQrState?: typeof emitState }).__mockPairQrState = emitState

let scanned: { token: string; purpose: PairQrPurpose } | null = null

export const pairQrCommands: MockCommands = {
  pair_qr_start: () => {
    const view: PairQrView = {
      payload_svg: FAKE_SVG,
      name: 'Тихий Банан',
      short_key: SHORT_KEY,
      expires_at_ms: Date.now() + WINDOW_MS,
      code: TYPED_CODE,
    }
    return resolve(view)
  },
  pair_qr_cancel: () => {
    scanned = null
    return resolve(null)
  },
  pair_qr_scan: ({ args }) => {
    const match = SCHEME.exec(String(args?.text ?? ''))
    const purpose: PairQrPurpose = match?.[1] === 't' ? 'transfer' : 'sync'
    if (!match || purpose !== args?.purpose) return Promise.reject('SYNC_QR_INVALID: not a Kopek code')
    scanned = { token: `mock-scan-${Date.now()}`, purpose }
    const target: PairTarget = {
      token: scanned.token,
      name: 'Сочный Апельсин',
      short_key: SHORT_KEY,
      purpose,
    }
    return resolve(target)
  },
  // The typed code is checked against the code the showing device shows (`pair_code_connect` in Rust).
  pair_code_connect: ({ args }) => {
    if (!/^\d{6}$/.test(String(args?.code ?? ''))) return Promise.reject('SYNC_BAD_CODE: not six digits')
    if (args?.code !== TYPED_CODE) return Promise.reject('SYNC_BAD_CODE: the code did not match')
    if (args?.purpose === 'sync') pairMockPeer()
    return resolve(null)
  },
  pair_qr_connect: ({ body }) => {
    const input = body as PairQrConnectInput
    if (!scanned || scanned.token !== input.token) return Promise.reject('NOT_FOUND: scanned code')
    if (scanned.purpose === 'transfer' && input.confirmation) {
      if (!spendConfirmation(input.confirmation))
        return Promise.reject('BIOMETRIC_CONFIRMATION_INVALID: spent or expired')
    } else if (scanned.purpose === 'transfer' && input.password !== 'secret') {
      return Promise.reject('SECRET: wrong password')
    }
    if (scanned.purpose === 'sync') pairMockPeer()
    scanned = null
    return resolve(null)
  },
}
