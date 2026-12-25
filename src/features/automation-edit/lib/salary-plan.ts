import { fiatRef } from '@/shared/lib/asset-ref'
import { dateInputToIso, localDate } from '@/shared/lib/planning'

/** `For which month` of a payout: the month before the one it comes in, or the same one. */
export type SalaryForMonth = 'previous' | 'current'

/** The months in the order the select lists them; the value is `for_month_offset` of the automation. */
export const SALARY_FOR_MONTH_OFFSET: Record<SalaryForMonth, number> = { previous: -1, current: 0 }

/** The month of the quarter a bonus comes in: 1 — January, April, July, October; 2 and 3 — the months after. */
export type QuarterMonth = 1 | 2 | 3
export const QUARTER_MONTHS: QuarterMonth[] = [1, 2, 3]

/** One payout: a salary, an advance (monthly) or a bonus (quarterly) — its own name, day, month it is for and amount. */
export interface SalaryPayout {
  name: string
  day: number
  /**
   * A bonus only: once a quarter, in this month of it; `null` — a bonus whose month is not picked yet (Q86: the form
   * asks it, no silent default); without it the payout is monthly.
   */
  quarterMonth?: QuarterMonth | null
  forMonth: SalaryForMonth
  shift: WorkdayShift
  /** `Varies — ask`: the amount is asked at each confirmation, `amount` is the usual one. */
  varies: boolean
  amount: string
  currency: string
}

/** What `Salary` (Auto-2 · 9) asks beyond the payouts: where it comes from and to, and who pays it. */
export interface SalaryDraft extends SalaryPayout {
  category: string
  storeId: string
  /** «От кого» (Q76): the employer every payout's income names; `''` or none — nobody. */
  contactId?: string
}

/** The two payouts a month can hold: the salary on the 5th for the month before, the advance on the 20th for this one. */
export function defaultPayout(kind: 'salary' | 'advance', name: string, currency: string): SalaryPayout {
  return {
    name,
    day: kind === 'salary' ? 5 : 20,
    forMonth: kind === 'salary' ? 'previous' : 'current',
    shift: 'back',
    varies: true,
    amount: '',
    currency,
  }
}

/**
 * The quarterly bonus (Q65): the 15th, for the month before, the amount asked. Its month of the quarter starts empty
 * (Q86, owner 29.11): a default «янв, апр, июл, окт» silently ran a bonus paid in фев, май, авг, ноя in the wrong months.
 */
export function defaultBonus(name: string, currency: string): SalaryPayout {
  return { ...defaultPayout('salary', name, currency), day: 15, quarterMonth: null }
}

/** A bonus whose month of the quarter is not picked: the form shows «Выберите месяцы выплаты» under the field. */
export const missingQuarterMonth = (payout: Pick<SalaryPayout, 'quarterMonth'>) => payout.quarterMonth === null

/** When a payout comes: every month on its day, a bonus once a quarter; a bonus without its month cannot be booked. */
export function salarySchedule(payout: Pick<SalaryPayout, 'day' | 'quarterMonth'>): Schedule {
  if (payout.quarterMonth === undefined) return { monthly: { day: payout.day } }
  if (payout.quarterMonth === null) throw new Error('a quarterly bonus needs its month of the quarter')
  return { quarterly: { day: payout.day, month: payout.quarterMonth } }
}

/** Part of the salary `Pay yourself first` moves to cash after it comes. */
export const SALARY_SHARE_PCT = 10

/** The monthly top-up the template books: the salary's category, wallet and usual amount. */
export function salaryInput(draft: SalaryDraft): AutomationInput {
  const asset = fiatRef(draft.currency)
  return {
    name: draft.name.trim(),
    active: true,
    preset: 'salary',
    schedule: salarySchedule(draft),
    starts_at: dateInputToIso(localDate(new Date())),
    optional: false,
    template: {
      type: 'topup',
      common: {
        timestamp: '',
        comment: '',
        categories: [draft.category],
        flow_id: null,
        contact_id: draft.contactId || null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: draft.storeId,
      asset: { symbol: asset.symbol, name: asset.name, coingecko_id: null, chain: asset.chain, contract: null },
      amount: draft.amount.trim(),
      fee: null,
      from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
    },
    amount_mode: draft.varies ? 'varies' : 'fixed',
    workday_shift: draft.shift,
    time: null,
    asks: false,
    for_month_offset: SALARY_FOR_MONTH_OFFSET[draft.forMonth],
  }
}
