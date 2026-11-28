/**
 * `What's new` of «Зарплата»: «От кого» — the employer (Q76), the quarterly bonus and forms opening filled (Q65, Q66).
 */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_SALARY_BONUS: WhatsNewEntry[] = [
  {
    id: 'salaryEmployer',
    date: '2026-11-29',
    points: [
      { key: 'salary', route: 'automations' },
      { key: 'regular', route: 'money-regular' },
      { key: 'contact', route: 'contacts' },
    ],
  },
  {
    id: 'salaryBonus',
    date: '2026-11-29',
    points: [
      { key: 'bonus', route: 'automations' },
      { key: 'edit', route: 'money-regular' },
    ],
  },
]
