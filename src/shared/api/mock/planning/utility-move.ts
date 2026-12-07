/** Commands: moving rent to another room of the company (the core's `rent_move`, in the mock's own terms). */

import { money } from './budget-calc'
import { fail, uuid, utilities } from './state'
import { paymentsOf } from './utility-calc'
import { itemAt } from '@/shared/lib/utility-rates'

const DEFAULT_FORMULA = 'amount / days_in_month * days_left'
const DAY_MS = 86_400_000

const housingOf = (item: UtilityItem) =>
  'housing' in item.kind ? item.kind.housing : fail('only rent can be moved', 'INVALID_INPUT')
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** The formula over the names the core allows; a name it does not know is an issue, as in the core. */
function evaluate(formula: string, names: Record<string, number>): { value: number } | { issue: FormulaIssue } {
  const unknown = formula.match(/[a-z_]+/gi)?.find((word) => !(word in names))
  if (unknown !== undefined)
    return {
      issue: {
        position: formula.indexOf(unknown) + 1,
        text_ru: `неизвестное имя «${unknown}»`,
        text_en: `unknown name "${unknown}"`,
      },
    }
  try {
    const value = Function(...Object.keys(names), `return (${formula})`)(...Object.values(names)) as number
    if (Number.isFinite(value)) return { value }
  } catch {
    // falls through to the issue below
  }
  return { issue: { position: 1, text_ru: 'формула не считается', text_en: 'the formula cannot be calculated' } }
}

export function previewRentMove(input: RentMoveInput): RentMovePreview {
  const old = utilities.find((entry) => entry.id === input.item_id) ?? fail('not found', 'MISSING')
  const terms = housingOf(old)
  const [year, month, day] = input.move_date.split('-').map(Number)
  const period = input.move_date.slice(0, 7)
  const monthDays = daysIn(year, month)
  const used = day - 1
  const priced = itemAt(old, period)
  const oldAmount = Number('housing' in priced.kind ? priced.kind.housing.amount : 0)
  const paid = (paymentsOf(old).get(period) ?? []).reduce(
    (sum, tx) => sum + ('payment' in tx ? Number(tx.payment.amount) : 0),
    0,
  )
  const formula = input.credit_formula?.trim() || old.credit_formula || DEFAULT_FORMULA
  let computed = 0
  let issue: FormulaIssue | null = null
  if (paid > 0) {
    const result = evaluate(formula, {
      amount: oldAmount,
      days_in_month: monthDays,
      days_used: used,
      days_left: monthDays - used,
    })
    if ('issue' in result) issue = result.issue
    else computed = Math.min(Math.max(result.value, 0), paid)
  }
  const credit = input.credit === null ? computed : Number(input.credit)
  const deltaDeposit = Number(input.deposit ?? 0) - Number(terms.deposit ?? 0)
  return {
    computed: money(computed),
    credit: money(credit),
    manual: input.credit !== null,
    old_amount: money(oldAmount),
    paid: money(paid),
    days_used: used,
    days_left: monthDays - used,
    days_in_month: monthDays,
    deposit_delta: money(deltaDeposit),
    first_payment: money(Math.max(Number(input.amount) - credit + deltaDeposit, 0)),
    formula,
    issue,
  }
}

export function moveRent(input: RentMoveInput): RentMoveResult {
  const preview = previewRentMove(input)
  if (preview.issue) fail(`formula: ${preview.issue.text_en}`, 'INVALID_INPUT')
  const old = utilities.find((entry) => entry.id === input.item_id) as UtilityItem
  const terms = housingOf(old)
  const previous = structuredClone(old)
  const before = new Date(new Date(`${input.move_date}T12:00:00Z`).getTime() - DAY_MS).toISOString().slice(0, 10)
  old.active = false
  old.kind = { housing: { ...terms, contract_to: before, automation_id: null } }
  const created: UtilityItem = {
    id: uuid(),
    name: input.new_name.trim(),
    active: true,
    currency: old.currency,
    property_id: old.property_id,
    store_id: old.store_id,
    category: old.category,
    kind: {
      housing: {
        ...terms,
        amount: input.amount,
        deposit: input.deposit,
        due_day: input.due_day,
        contract_from: input.move_date,
        contract_to: input.contract_to,
      },
    },
    rates: [{ from: input.move_date.slice(0, 7), tariff: null, formula: null, amount: input.amount }],
    credit_formula: preview.formula === DEFAULT_FORMULA ? undefined : preview.formula,
    move_credit: {
      from_item: old.id,
      month: input.move_date.slice(0, 7),
      amount: preview.credit,
      manual: preview.manual,
      deposit_delta: preview.deposit_delta,
    },
  }
  utilities.push(created)
  return { old, new: created, previous }
}

export function undoRentMove(previous: UtilityItem, newId: string): null {
  const index = utilities.findIndex((entry) => entry.id === newId)
  if (index >= 0) utilities.splice(index, 1)
  const oldIndex = utilities.findIndex((entry) => entry.id === previous.id)
  if (oldIndex >= 0) utilities[oldIndex] = previous
  return null
}

/** What the new room's first payment is cut by, and the amount it asks: `null` credit when no move applies. */
export function firstPaymentOf(
  item: UtilityItem,
  period: string,
  amount: string,
): { amount: string; credit: string | null; includesDeposit: boolean } {
  const moved = item.move_credit
  const first = [...paymentsOf(item).values()].every((list) => list.length === 0)
  if (!moved || !first || period < moved.month) {
    // As the core bills it: the first rent carries the deposit, unless it was paid before the home was added.
    const rent = 'housing' in item.kind ? item.kind.housing : null
    const deposit = first && rent && !rent.deposit_settled ? Math.max(Number(rent.deposit ?? 0), 0) : 0
    return {
      amount: deposit > 0 ? money(Number(amount) + deposit) : amount,
      credit: null,
      includesDeposit: deposit > 0,
    }
  }
  const delta = Number(moved.deposit_delta)
  const credit = Number(moved.amount) + Math.max(-delta, 0)
  return {
    amount: money(Math.max(Number(amount) + Math.max(delta, 0) - credit, 0)),
    credit: credit > 0 ? money(credit) : null,
    includesDeposit: delta > 0,
  }
}

/** The move's commands; `undefined` when `cmd` is not one. */
export function planRentMove(cmd: string, args: Record<string, unknown> | undefined): unknown {
  const input = args?.input as RentMoveInput
  switch (cmd) {
    case 'preview_rent_move':
      return previewRentMove(input)
    case 'move_rent':
      return moveRent(input)
    case 'undo_rent_move':
      return undoRentMove(args?.previous as UtilityItem, String(args?.newId))
    default:
      return undefined
  }
}
