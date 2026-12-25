/** The rows of «Уведомления» (board 397321) and the backend categories each one switches together. */
export interface NoticeRow {
  id: string
  categories: NoticeCategory[]
  /** Has a line under the name. */
  hint?: boolean
  /** Always on (security). */
  fixed?: boolean
}

export const NOTICE_GROUPS: readonly { id: 'money' | 'capital' | 'other'; rows: NoticeRow[] }[] = [
  {
    id: 'money',
    rows: [
      { id: 'shortfall', categories: ['shortfall'] },
      { id: 'budget', categories: ['budget', 'goal'], hint: true },
      { id: 'regular', categories: ['reminder', 'utilities', 'rent', 'loan', 'tax', 'vehicle'], hint: true },
      { id: 'debt', categories: ['debt', 'expected'] },
    ],
  },
  {
    id: 'capital',
    rows: [
      { id: 'prices', categories: ['price_alert', 'rates'] },
      { id: 'strategy', categories: ['health'], hint: true },
      { id: 'deposits', categories: ['deposit', 'loyalty'] },
    ],
  },
  {
    id: 'other',
    rows: [
      { id: 'automation', categories: ['automation', 'bybit_import'] },
      { id: 'security', categories: ['security'], hint: true, fixed: true },
    ],
  },
]

/** A row is on when any of its categories is. */
export function rowEnabled(row: NoticeRow, config: readonly NoticeCategoryCfg[]): boolean {
  return config.some((entry) => row.categories.includes(entry.category) && entry.enabled)
}

/** The categories with a row's ones switched to `on`; the rest unchanged. */
export function switchRow(row: NoticeRow, config: readonly NoticeCategoryCfg[], on: boolean): NoticeCategoryCfg[] {
  return config.map((entry) => (row.categories.includes(entry.category) ? { ...entry, enabled: on } : entry))
}

/** Days ahead a category's notice comes by default, as `NoticeCategory::default_lead_days` in Rust. */
function defaultLeadDays(category: NoticeCategory): number {
  if (['loan', 'rent', 'utilities', 'debt', 'shortfall'].includes(category)) return 1
  if (category === 'deposit' || category === 'loyalty') return 7
  if (category === 'tax' || category === 'goal' || category === 'vehicle') return 14
  return 0
}

/** Every category, the stored switches or the defaults of a missing one (on), as `NotificationSettings::category`. */
export function fullConfig(config: readonly NoticeCategoryCfg[]): NoticeCategoryCfg[] {
  const all = NOTICE_GROUPS.flatMap((group) => group.rows.flatMap((row) => row.categories))
  return all.map(
    (category) =>
      config.find((entry) => entry.category === category) ?? {
        category,
        enabled: true,
        lead_days: defaultLeadDays(category),
        auto_reminders: true,
      },
  )
}
