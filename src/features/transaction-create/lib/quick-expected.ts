import { formatDayMonthShort } from '@/shared/lib/format'

import type { QuickFormState, QuickKind } from './quick-form'
import { templateSaveOf, type TemplateSave } from './quick-template'

/**
 * Money not booked yet (spec redesign-b v3.4, ADR 06): a quick operation can be «Запланировано» on a date, «В пути»
 * within a window, or an expense whose refund is awaited. The first two write an expected item instead of an operation;
 * a refund books the expense and expects its money back.
 */
export type QuickExpectedState = 'planned' | 'in_transit' | 'refund'

export interface QuickExpected {
  state: QuickExpectedState
  /** `YYYY-MM-DD`: the window the money comes in; a plan has one day. */
  earliest: string
  latest: string
}

/** «до 3 / 10 / 30 / 60 дней» of the window sheet (board «In transit options»). */
export const EXPECTED_WINDOWS = [3, 10, 30, 60] as const

/** The entries the date sheet offers for this kind: a refund only for an expense, nothing for an exchange. */
export function expectedEntries(kind: QuickKind): QuickExpectedState[] {
  if (kind === 'payment') return ['refund']
  return kind === 'topup' || kind === 'transfer' ? ['planned', 'in_transit'] : []
}

export function shiftDay(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const moved = new Date(year, month - 1, date + days)
  return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}-${String(moved.getDate()).padStart(2, '0')}`
}

/** The window from `day` to `days` later. */
export function windowOf(state: QuickExpectedState, day: string, days: number): QuickExpected {
  return { state, earliest: day, latest: shiftDay(day, days) }
}

/** The days in a window, for the chip that is lit. */
export const windowDays = (expected: QuickExpected) =>
  Math.round((Date.parse(expected.latest) - Date.parse(expected.earliest)) / 86_400_000)

/** What a save writes for a form that is planned, in transit or expects a refund. */
export interface PlanSave {
  plan: ExpectedInput
  /** A refund books the expense first; the plan's `note` is then its own. */
  book?: TransactionInput
}

const storeOf = (ref: AccountRef | null): string | null => (ref && 'store' in ref ? ref.store : null)
const assetOf = (asset: AssetIdent): AssetRef => ({ ...asset, quote: asset.symbol })

/** The expected item of the form, or `null` when the form books an ordinary operation. */
export function planSaveOf(form: QuickFormState, input: TransactionInput): PlanSave | null {
  const expected = form.expected
  if (!expected || !expectedEntries(form.kind).includes(expected.state)) return null
  const window = { earliest: expected.earliest, latest: expected.latest, note: input.common.comment }
  if (expected.state === 'refund' && input.type === 'payment') {
    const from = input.to && !('store' in input.to) ? { from: input.to } : {}
    const plan: ExpectedInput = {
      kind: 'refund',
      ...from,
      to_store_id: input.store_id,
      asset: assetOf(input.asset),
      amount: input.amount,
      ...window,
    }
    return { plan: { ...plan, state: 'in_transit' }, book: input }
  }
  const state = expected.state === 'planned' ? 'planned' : 'in_transit'
  if (input.type === 'topup') {
    const from = input.from ? { from: input.from } : {}
    return {
      plan: {
        kind: 'income',
        ...from,
        to_store_id: input.store_id,
        asset: assetOf(input.asset),
        amount: input.amount,
        state,
        ...window,
      },
    }
  }
  if (input.type === 'transfer') {
    const target = storeOf(input.to)
    if (!target) return null
    // A planned own transfer keeps its sum out of «Можно потратить» (v34-q3, board «50 000 ₽ отложено»).
    const reserve = state === 'planned' && storeOf(input.from) !== null
    return {
      plan: {
        kind: 'transfer',
        from: input.from,
        to_store_id: target,
        asset: assetOf(input.asset),
        amount: input.amount,
        state,
        reserve,
        ...window,
      },
    }
  }
  return null
}

/**
 * The write of a new quick operation: an expected item when the form is planned or in transit, else the income split
 * (`split`), else through its template, else the operation itself.
 */
export function quickSaveOf<Split>(
  form: QuickFormState,
  input: TransactionInput,
  split: Split | null,
): PlanSave | Split | TemplateSave | TransactionInput {
  return planSaveOf(form, input) ?? split ?? templateSaveOf(form, input) ?? input
}

/** «1 дек», «1–11 дек» or «28 ноя – 8 дек»: the window as the chip and the line say it. */
export function windowText(expected: QuickExpected): string {
  if (expected.earliest === expected.latest) return formatDayMonthShort(expected.earliest)
  const [from, to] = [formatDayMonthShort(expected.earliest), formatDayMonthShort(expected.latest)]
  const sameMonth = expected.earliest.slice(0, 7) === expected.latest.slice(0, 7)
  return sameMonth ? `${from.replace(/\D+$/, '').trim()}–${to}` : `${from} – ${to}`
}
