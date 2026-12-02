/** `What's new`: the cost method of the crypto tax is a setting (FIFO by default), the personal taxes follow it. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CRYPTO_METHOD: WhatsNewEntry[] = [
  {
    id: 'cryptoMethod',
    date: '2026-12-02',
    points: [
      { key: 'setting', route: 'settings:taxes' },
      { key: 'page', route: 'money-tax-personal' },
      { key: 'fees', route: 'money-tax-personal' },
    ],
  },
]
