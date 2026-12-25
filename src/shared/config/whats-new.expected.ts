/** `What's new` of planned and in-transit money in quick add and its list (spec redesign-b v3.4, T108, T109). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_EXPECTED: WhatsNewEntry[] = [
  { id: 'quickExpected', date: '2026-12-01', points: [{ key: 'quick', route: 'dashboard' }] },
  { id: 'planned', date: '2026-12-01', points: [{ key: 'list', route: 'money-upcoming' }] },
  {
    id: 'vehicleLog',
    date: '2026-12-01',
    points: [
      { key: 'record', route: 'wallet' },
      { key: 'osago', route: 'wallet' },
      { key: 'cost', route: 'wallet' },
      { key: 'revalue', route: 'wallet' },
    ],
  },
  {
    id: 'bulkDateExport',
    date: '2026-12-01',
    points: [
      { key: 'date', route: 'money-operations' },
      { key: 'zip', route: 'money-operations' },
    ],
  },
  {
    id: 'documents',
    date: '2026-12-01',
    points: [
      { key: 'list', route: 'documents' },
      { key: 'editor', route: 'documents' },
      { key: 'templates', route: 'document-templates' },
      { key: 'settings', route: 'settings' },
      { key: 'import', route: 'contacts' },
      { key: 'lookup', route: 'contacts' },
    ],
  },
]
