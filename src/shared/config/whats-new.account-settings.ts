/** `What's new` of the account settings and sub-accounts («Цвет и заметка», «Новый субсчёт»): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_SETTINGS: WhatsNewEntry[] = [
  {
    // Owner 26.12: the cash page is one wallet, no «По валютам» card.
    id: 'cashOneWallet',
    date: '2026-12-26',
    points: [{ key: 'wallet', route: 'wallet' }],
  },
  {
    // Owner 07.12: no switches that cannot be flipped, no fixed «Группа», one door to the change of kind.
    id: 'accountSettings2',
    date: '2026-12-07',
    points: [
      { key: 'accounting', route: 'wallet' },
      { key: 'general', route: 'wallet' },
    ],
  },
  {
    id: 'accountSettings',
    date: '2026-11-27',
    points: [
      { key: 'color', route: 'wallet' },
      { key: 'subAccount', route: 'wallet' },
    ],
  },
]
