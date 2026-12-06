import { type RuleLine, ruleError, ruleLines, sameRule, toRule } from './pot-rule'

/** The plan dialog's fields as the user types them, and the draft the core previews and stores (budget rework W4, D5). */
export interface PlanFields {
  /** The share of income put aside, as a percent. */
  percent: string
  mode: DailyBudgetMode
  manualIncome: string
  manualExpenses: string
  carry: boolean
  /** Device setting; empty = the system's zone. */
  timezone: string
  /** How the month's put-aside is split between the pots (budget rework W5). */
  rule: RuleLine[]
}

export type PlanFieldError = 'percent' | 'amount' | null

const parsed = (raw: string) => Number(raw.trim().replace(',', '.'))

/** The stored plan as fields; the dialog starts from it and «Отмена» returns to it. */
export function planFields(
  settings:
    | (Pick<Settings, 'savings_rate' | 'daily_budget_mode' | 'manual_income' | 'manual_expenses' | 'carry_since'> &
        Partial<Pick<Settings, 'put_aside'>>)
    | null,
  timezone: string,
): PlanFields {
  return {
    percent: settings ? String(Math.round(Number(settings.savings_rate) * 10_000) / 100) : '',
    mode: settings?.daily_budget_mode ?? 'month',
    manualIncome: settings?.manual_income ?? '',
    manualExpenses: settings?.manual_expenses ?? '',
    carry: (settings?.carry_since ?? null) !== null,
    timezone,
    rule: ruleLines(settings?.put_aside),
  }
}

/** A share is a number from 0 to 100; the field is required. */
export function percentError(raw: string): PlanFieldError {
  const value = parsed(raw)
  return raw.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100 ? null : 'percent'
}

/** A usual month's sum: blank (not set) or a number that is not negative. */
export function manualError(raw: string): PlanFieldError {
  if (raw.trim() === '') return null
  const value = parsed(raw)
  return Number.isFinite(value) && value >= 0 ? null : 'amount'
}

export const fieldsValid = (fields: PlanFields): boolean =>
  percentError(fields.percent) === null &&
  manualError(fields.manualIncome) === null &&
  manualError(fields.manualExpenses) === null &&
  ruleError(fields.rule) === null

/**
 * The draft of valid fields. The carry keeps the month it already starts from; switched on here it starts from
 * `carryFrom` (the first month the balance shows).
 */
export function toPlanDraft(fields: PlanFields, stored: string | null, carryFrom: string): PlanDraft | null {
  if (!fieldsValid(fields)) return null
  const manual = (raw: string) => (raw.trim() === '' || parsed(raw) === 0 ? null : String(parsed(raw)))
  return {
    savings_rate: String(Math.round(parsed(fields.percent) * 100) / 10_000),
    daily_budget_mode: fields.mode,
    manual_income: manual(fields.manualIncome),
    manual_expenses: manual(fields.manualExpenses),
    carry_since: fields.carry ? (stored ?? carryFrom) : null,
    put_aside: toRule(fields.rule),
  }
}

export const sameFields = (left: PlanFields, right: PlanFields): boolean =>
  sameRule(left.rule, right.rule) &&
  (Object.keys(left) as (keyof PlanFields)[])
    .filter((key) => key !== 'rule')
    .every((key) => String(left[key]).trim() === String(right[key]).trim())

export type AfterKey = 'fixed' | 'put_aside' | 'flexible' | 'per_day'

export interface AfterRow {
  key: AfterKey
  before: number
  after: number
  /** `after − before`; zero when the draft leaves the figure alone. */
  delta: number
}

/** «После применения»: the three parts of the income and the day's allowance, was → will be. */
export function afterRows(preview: Pick<PlanPreview, 'before' | 'after'>): AfterRow[] {
  return (['fixed', 'put_aside', 'flexible', 'per_day'] as const).map((key) => {
    const before = Number(preview.before[key])
    const after = Number(preview.after[key])
    return { key, before, after, delta: Math.round((after - before) * 100) / 100 }
  })
}

export interface LowView {
  balance: number
  /** Day of the month. */
  day: number
  short: boolean
  /** The lowest day is the eve of the next income. */
  eve: boolean
  incomeDay: number | null
  incomeName: string | null
}

const dayOf = (date: string) => Number(date.slice(8, 10))

/** «Минимум 14 200 ₽ 17-го, за день до аванса»: the lowest point in the words the sentence needs. */
export function lowView(low: ProjectionLow): LowView {
  const day = dayOf(low.date)
  const incomeDay = low.next_income ? dayOf(low.next_income) : null
  const sameMonth = low.next_income?.slice(0, 7) === low.date.slice(0, 7)
  return {
    balance: Number(low.balance),
    day,
    short: Number(low.balance) < 0,
    eve: sameMonth && incomeDay === day + 1,
    incomeDay,
    incomeName: low.next_income_name,
  }
}
