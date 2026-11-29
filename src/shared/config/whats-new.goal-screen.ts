/** `What's new` of the goal screen (boards 529264, 995356): its own file, so the redesign's screens do not share lines. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_GOAL_SCREEN: WhatsNewEntry[] = [
  {
    id: 'goalScreen',
    date: '2026-11-27',
    points: [
      { key: 'screen', route: 'money-goal' },
      { key: 'forecast', route: 'money-goal' },
    ],
  },
]
