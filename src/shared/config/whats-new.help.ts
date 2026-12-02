/** `What's new` of the help (Q52): Ctrl K › «Справка», the `?` key. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_HELP: WhatsNewEntry[] = [
  {
    id: 'helpCenter',
    date: '2026-11-28',
    points: [{ key: 'palette', route: 'dashboard' }],
  },
  {
    id: 'themesEntry',
    date: '2026-12-02',
    points: [{ key: 'where', route: 'settings:appearance' }],
  },
]
