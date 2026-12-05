/** What a sentence needs to name: a sum (drawn by `Money`, never formatted here) or a plain word or number. */
export type SentencePart = { kind: 'money'; value: string } | { kind: 'text'; value: string | number }

export interface ActionText {
  titleKey: string
  reasonKey: string
  parts: Record<string, SentencePart>
}

const money = (value: string | null | undefined): SentencePart => ({ kind: 'money', value: value ?? '0' })
const text = (value: string | number): SentencePart => ({ kind: 'text', value })

/** The i18n keys and the parts of the two lines of an item of «Что сделать»; `name` is the category, goal or payee as the screen names it. */
export function actionText(action: BudgetAction, name: string): ActionText {
  const extra = action.extra
  const base = { name: text(name), limit: money(action.limit), usual: money(action.usual) }
  switch (action.code) {
    case 'overspent':
      return {
        titleKey: 'budgetPage.todo.overspent.title',
        reasonKey: action.forecast ? 'budgetPage.todo.overspent.reason' : 'budgetPage.todo.overspent.reasonShort',
        parts: { ...base, amount: money(action.amount), forecast: money(action.forecast) },
      }
    case 'forecast_over':
      return {
        titleKey: 'budgetPage.todo.forecast.title',
        reasonKey: 'budgetPage.todo.forecast.reason',
        parts: { ...base, forecast: money(action.forecast), amount: money(action.amount) },
      }
    case 'growing_unlimited':
      return {
        titleKey: 'budgetPage.todo.growing.title',
        reasonKey: 'budgetPage.todo.growing.reason',
        parts:
          extra?.kind === 'growing'
            ? { ...base, months: text(extra.months), first: money(extra.first), last: money(extra.last) }
            : { ...base, months: text(0), first: money(null), last: money(action.amount) },
      }
    case 'goal_behind': {
      const goal = extra?.kind === 'goal' ? extra : null
      return {
        titleKey: 'budgetPage.todo.goal.title',
        reasonKey: goal?.automated ? 'budgetPage.todo.goal.reasonAutomated' : 'budgetPage.todo.goal.reason',
        parts: { ...base, need: money(goal?.need_per_month ?? action.amount), done: money(goal?.contributed) },
      }
    }
    case 'recurring_unautomated': {
      const recurring = extra?.kind === 'recurring' ? extra : null
      return {
        titleKey: 'budgetPage.todo.recurring.title',
        reasonKey: 'budgetPage.todo.recurring.reason',
        parts: {
          ...base,
          amount: money(action.amount),
          months: text(recurring?.months ?? 0),
          day: text(recurring?.day ?? 0),
        },
      }
    }
  }
}

export type DeltaTone = 'bad' | 'good' | 'neutral'

/** The forecast against the usual month, percent; none without a usual month. */
export function deltaPct(forecast: string | number, usual: string | number): number | null {
  const base = Number(usual)
  if (!(base > 0)) return null
  return Math.round((Number(forecast) / base - 1) * 100)
}

/** Red above +15 %, green below −5 %. */
export function deltaTone(pct: number | null): DeltaTone {
  if (pct === null) return 'neutral'
  if (pct > 15) return 'bad'
  if (pct < -5) return 'good'
  return 'neutral'
}

export interface StructureBar {
  month: string
  fixed: number
  flexible: number
  putAside: number
  forecast: number
  income: number
  current: boolean
}

export interface StructureScale {
  bars: StructureBar[]
  top: number
}

/** The 6 months as shares of the tallest column (income counts), and the shown month's forecast above its flexible part. */
export function structureScale(structure: readonly StructureMonth[]): StructureScale {
  const last = structure.length - 1
  const bars = structure.map((entry, index) => {
    const flexible = Number(entry.flexible)
    const forecast =
      index === last && entry.flexible_forecast !== null ? Math.max(0, Number(entry.flexible_forecast) - flexible) : 0
    return {
      month: entry.month,
      fixed: Number(entry.fixed),
      flexible,
      putAside: Number(entry.put_aside),
      forecast,
      income: Number(entry.income),
      current: index === last,
    }
  })
  const top = Math.max(
    1,
    ...bars.map((bar) => Math.max(bar.fixed + bar.flexible + bar.putAside + bar.forecast, bar.income)),
  )
  return { bars, top }
}

/** The heat of a day, 0..4, against the dearest day of the month. */
export function heatLevel(spent: string | number, max: number): 0 | 1 | 2 | 3 | 4 {
  const value = Number(spent)
  if (!(value > 0) || !(max > 0)) return 0
  const share = value / max
  return share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1
}

/** Empty cells before the 1st of `month` in a week that starts on Monday. */
export function weekOffset(month: string): number {
  const [year, number] = month.split('-').map(Number)
  return (new Date(year, number - 1, 1).getDay() + 6) % 7
}

export type WhereKind = BudgetWhereKind | 'from_previous'

export interface WhereShare {
  kind: WhereKind
  value: number
  /** Share of the strip's total, 0..100. */
  pct: number
  /** Drawn in the strip; «взято из прошлых остатков» is only a row. */
  segment: boolean
}

/**
 * The where-it-went rows with their share of the strip. When the income covers everything the rows add up to it and
 * «left» is the last segment. When the outflows exceed it, «left» is negative: the strip is the outflows alone and the
 * shortfall is a row of its own, «taken from earlier balances», in the other sign.
 */
export function whereShares(where: BudgetWhere): WhereShare[] {
  const left = where.rows.find((row) => row.kind === 'left')
  const short = left !== undefined && Number(left.value) < 0
  const drawn = where.rows
    .filter((row) => !(short && row.kind === 'left'))
    .map((row) => ({ kind: row.kind as WhereKind, value: Math.max(0, Number(row.value)), segment: true }))
  const total = drawn.reduce((sum, row) => sum + row.value, 0)
  const rows = short
    ? [...drawn, { kind: 'from_previous' as const, value: -Number(left.value), segment: false }]
    : drawn
  return rows.map((row) => ({ ...row, pct: total > 0 ? (row.value / total) * 100 : 0 }))
}

/** Rows with nothing spent and no limit fold into one line; the rest keep their order. */
export function splitIdle(rows: readonly BudgetCategory[]): { active: BudgetCategory[]; idle: BudgetCategory[] } {
  const idle = rows.filter((row) => !(Number(row.spent) > 0) && row.limit === null)
  return { active: rows.filter((row) => !idle.includes(row)), idle }
}

/** `limit` over the spent: how full the bar is, 0..100. */
export function fillPct(spent: string | number, limit: string | number | null): number {
  const cap = Number(limit)
  return cap > 0 ? Math.min(100, (Number(spent) / cap) * 100) : 0
}

/** The everyday spending of the months before the shown one, on average; none without a month behind. */
export function flexibleAverage(structure: readonly StructureMonth[]): number | null {
  const before = structure.slice(0, -1).filter((entry) => Number(entry.flexible) > 0)
  return before.length ? before.reduce((sum, entry) => sum + Number(entry.flexible), 0) / before.length : null
}

/** The dearest lived day of the month. */
export function priciestDay(days: readonly BudgetDay[], lived: number): BudgetDay | null {
  return days
    .filter((day) => day.day <= lived && Number(day.spent) > 0)
    .reduce<BudgetDay | null>((best, day) => (!best || Number(day.spent) > Number(best.spent) ? day : best), null)
}
