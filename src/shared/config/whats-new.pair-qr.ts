/** `What's new` of pairing by QR or typed code (qr-pairing T9/T10). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PAIR_QR: WhatsNewEntry[] = [
  {
    id: 'qrCamera',
    date: '2026-12-17',
    points: [{ key: 'cancel', route: 'settings' }],
  },
  {
    id: 'pairQr',
    date: '2026-12-02',
    points: [
      { key: 'join', route: 'settings' },
      { key: 'show', route: 'settings' },
      { key: 'noCompare', route: 'settings' },
    ],
  },
]
