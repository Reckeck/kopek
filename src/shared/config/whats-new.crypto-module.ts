/** `What's new` of the crypto module gate (owner, Q17): crypto shows from level 3, Settings › «Модули» switches it. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CRYPTO_MODULE: WhatsNewEntry[] = [
  {
    id: 'cryptoSettingsBack',
    date: '2026-12-01',
    points: [
      { key: 'addresses', route: 'settings-sources' },
      { key: 'networks', route: 'settings-sources' },
      { key: 'wipe', route: 'settings-sources' },
    ],
  },
  {
    id: 'cryptoModule',
    date: '2026-11-27',
    points: [
      { key: 'module', route: 'crypto-module' },
      { key: 'switch', route: 'settings' },
    ],
  },
]
