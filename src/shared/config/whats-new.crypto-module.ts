/** `What's new` of the crypto module gate (owner, Q17): crypto shows from level 3, Settings › «Модули» switches it. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CRYPTO_MODULE: WhatsNewEntry[] = [
  {
    id: 'cryptoModule',
    date: '2026-11-27',
    points: [
      { key: 'module', route: 'crypto-module' },
      { key: 'switch', route: 'settings' },
    ],
  },
]
