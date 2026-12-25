/** `What's new`, optional automations: a run that books nothing reads «не было», not a failure. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AUTOMATION_OPTIONAL: WhatsNewEntry[] = [
  {
    id: 'automationOptional',
    date: '2026-12-26',
    points: [{ key: 'switch', route: 'automations' }],
  },
]
