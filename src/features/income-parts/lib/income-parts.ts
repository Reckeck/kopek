import { MAX_DISTRIBUTION_ROWS } from '@/shared/lib/limits'
import { decimalAdd, decimalCmp, decimalSub, parseDecimal } from '@/shared/lib/decimal'

/** One part of an income that arrived in parts (spec redesign-b B9, core S1): an own account and its sum. */
export interface IncomePartRow {
  storeId: string
  amount: string
}

export const MAX_PART_ROWS = MAX_DISTRIBUTION_ROWS
export const emptyPart = (): IncomePartRow => ({ storeId: '', amount: '' })

/** What the parts leave of the total (`total − Σ parts`, exact); `null` while a sum is not a number. */
export function partsRest(total: string, parts: readonly IncomePartRow[]): string | null {
  let rest: string | null = parseDecimal(total)
  for (const part of parts) rest = rest === null ? null : decimalSub(rest, part.amount.trim() || '0')
  return rest
}

export type PartsProblem = 'count' | 'store' | 'amount' | 'sum' | 'tooMany'

/** What keeps the parts from saving (S1): at least two, each an account and a positive sum, adding up to the total. */
export function partsProblem(total: string, parts: readonly IncomePartRow[]): PartsProblem | null {
  if (parts.length < 2) return 'count'
  if (parts.length > MAX_PART_ROWS) return 'tooMany'
  if (parts.some((part) => !part.storeId)) return 'store'
  if (parts.some((part) => decimalCmp(parseDecimal(part.amount) ?? '0', '0') !== 1)) return 'amount'
  const rest = partsRest(total, parts)
  return rest !== null && decimalCmp(rest, '0') === 0 ? null : 'sum'
}

/** «Остаток → счёт»: the last row takes what the others leave. */
export function fillLastPart(total: string, parts: readonly IncomePartRow[]): IncomePartRow[] {
  if (!parts.length) return []
  const others = parts.slice(0, -1)
  const rest = partsRest(total, others)
  if (rest === null || decimalCmp(rest, '0') !== 1) return [...parts]
  return [...others, { ...parts[parts.length - 1], amount: decimalAdd(rest, '0') ?? rest }]
}

/** The core's parts. */
export const partsInput = (parts: readonly IncomePartRow[]): ReceivedPartInput[] =>
  parts.map((part) => ({ store_id: part.storeId, amount: parseDecimal(part.amount) ?? part.amount }))

/** The rows of stored parts (an edit). */
export const partRowsOf = (parts: readonly ReceivedPartInput[] | readonly ReceivedPart[]): IncomePartRow[] =>
  parts.map((part) => ({ storeId: part.store_id, amount: part.amount }))
