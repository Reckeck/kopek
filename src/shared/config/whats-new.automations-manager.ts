/** `What's new` of the automations manager (owner queue Q116): goal forms (step B), list and picker (step A),
 * one list on the account page too (Q128), the old card's actions in the editor's «⋯» (Q129),
 * a scheme's «Что будет происходить» (Q130). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AUTOMATIONS_MANAGER: WhatsNewEntry[] = [
  {
    id: 'automationsManager',
    date: '2026-11-29',
    points: [
      { key: 'goalForms', route: 'automations' },
      { key: 'autoName', route: 'automations' },
      { key: 'transferContact', route: 'automations' },
      { key: 'editInPlace', route: 'automations' },
      { key: 'groups', route: 'automations' },
      { key: 'onePlace', route: 'automations' },
      { key: 'sidebar', route: 'automations' },
      { key: 'accountBlock', route: 'wallet' },
      { key: 'editorMenu', route: 'automations' },
      { key: 'schemeSteps', route: 'automations' },
    ],
  },
]
