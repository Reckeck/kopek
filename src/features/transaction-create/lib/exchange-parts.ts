import { decimalCmp, decimalSub, parseDecimal } from '@/shared/lib/decimal'
import { type FieldError, positiveAmount, required } from '@/shared/lib/form'

/**
 * Q125 (owner, 30.11): an exchange received on several wallets in one operation — «Получено» 26 000 ฿, of which
 * 6 000 ฿ in «Cash» and the rest on the first wallet. The form keeps the total in «Получено» (the rate reads it) and
 * the other wallets as rows; the first wallet gets what the rows leave.
 */
export interface QuickPart {
  storeId: string
  /** Plain decimal, in the received currency. */
  amount: string
}

export const emptyPart = (): QuickPart => ({ storeId: '', amount: '' })

/** What the first wallet keeps: the total less the other rows; `null` while a sum is not a number. */
export function firstPartAmount(total: string, parts: QuickPart[]): string | null {
  let rest: string | null = parseDecimal(total)
  for (const part of parts) {
    if (rest === null) return null
    rest = decimalSub(rest, part.amount || '0')
  }
  return rest
}

/** Per row: the wallet and the sum (rule 13), each part on a wallet of its own, never the giving one. */
export interface PartErrors {
  rows: { storeId: FieldError; amount: FieldError }[]
  /** Said under the rows: the first wallet would get nothing. */
  rest: FieldError
}

export function partErrors(
  form: { storeId: string; toStoreId: string; toAmount: string },
  parts: QuickPart[],
): PartErrors {
  const taken = new Set([form.storeId, form.toStoreId])
  const rows = parts.map((part) => {
    let storeId = required(part.storeId, 'pickStore')
    if (!storeId && taken.has(part.storeId)) storeId = required(null, 'pickOtherWallet')
    if (part.storeId) taken.add(part.storeId)
    return { storeId, amount: positiveAmount(part.amount) }
  })
  const rest = parts.length ? firstPartAmount(form.toAmount, parts) : '1'
  const short = rest !== null && decimalCmp(rest, '0') !== 1
  return { rows, rest: short ? required(null, 'exchangePartsExceed') : null }
}

/** No error anywhere in the rows. */
export const partsValid = (errors: PartErrors) =>
  !errors.rest && errors.rows.every((row) => !row.storeId && !row.amount)

/** The backend's `to_parts`: none for one wallet, else the first wallet with the rest and then each row. */
export function partsInput(toStoreId: string, total: string, parts: QuickPart[]): ReceivedPartInput[] {
  if (!parts.length) return []
  const first = firstPartAmount(total.trim(), parts) ?? '0'
  return [
    { store_id: toStoreId, amount: first },
    ...parts.map((part) => ({ store_id: part.storeId, amount: part.amount.trim() })),
  ]
}

/** The rows of a stored exchange: every part but the first (the form's «Получено» wallet). */
export function storedParts(record: ConvertTx): QuickPart[] {
  return (record.to_parts ?? []).slice(1).map((part) => ({ storeId: part.store_id, amount: part.amount }))
}
