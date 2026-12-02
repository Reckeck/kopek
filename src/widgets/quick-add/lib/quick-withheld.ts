import { i18n } from '@/shared/config/i18n'
import { decimalCmp, parseDecimal } from '@/shared/lib/decimal'
import { grossOf, rateOf, withheldFromGross } from '@/shared/lib/withheld'

/**
 * «Налог удержан» of an income (receipt-tax-cashback M4): the tax the payer withheld before the money arrived. The
 * form's amount is what arrived (net); the user types either the tax or the gross («начислено»), the other follows live.
 * The backend stores the tax; gross and the rate are derived.
 */
export interface WithheldDraft {
  kind: WithheldKind
  /** The tax as typed (the one that counts unless `byGross`). */
  amount: string
  /** The gross as typed (the one that counts when `byGross`). */
  gross: string
  /** `true`: the gross was typed last and the tax follows it and what arrived; `false`: the tax was typed. */
  byGross: boolean
}

export const WITHHELD_KINDS: readonly WithheldKind[] = ['income_tax', 'dividend_tax', 'other']

export function emptyWithheld(): WithheldDraft {
  return { kind: 'income_tax', amount: '', gross: '', byGross: false }
}

/** A stored tax as a draft: typed by amount. */
export function draftFromWithheld(withheld: Withheld | undefined): WithheldDraft {
  return withheld ? { ...emptyWithheld(), kind: withheld.kind, amount: withheld.amount } : emptyWithheld()
}

/** The tax, the gross and the rate for what arrived (`net`); a side that cannot be known yet is blank. */
export function settleWithheld(net: string, draft: WithheldDraft): { amount: string; gross: string; rate: string } {
  const arrived = parseDecimal(net)
  if (draft.byGross) {
    const gross = parseDecimal(draft.gross) ?? ''
    const amount = arrived && gross ? (withheldFromGross(gross, arrived) ?? '') : ''
    return { amount, gross, rate: arrived && amount ? (rateOf(arrived, amount) ?? '') : '' }
  }
  const amount = parseDecimal(draft.amount) ?? ''
  return {
    amount,
    gross: arrived && amount ? (grossOf(arrived, amount) ?? '') : '',
    rate: arrived && amount ? (rateOf(arrived, amount) ?? '') : '',
  }
}

/** The tax the backend takes; `null` for a blank or zero one (nothing withheld). */
export function withheldOf(net: string, draft: WithheldDraft): Withheld | null {
  const { amount } = settleWithheld(net, draft)
  return amount !== '' && decimalCmp(amount, '0') === 1 ? { amount, kind: draft.kind } : null
}

/** What is wrong (said on save under the field, rule 13): not a number, negative, a gross below what arrived. */
export function withheldError(net: string, draft: WithheldDraft): string | null {
  const t = i18n.global.t
  const typed = draft.byGross ? draft.gross : draft.amount
  if (typed.trim() === '') return null
  const number = parseDecimal(typed)
  if (number === null) return t('withheld.number')
  if (decimalCmp(number, '0') === -1) return t('withheld.negative')
  const arrived = parseDecimal(net)
  if (draft.byGross && arrived && decimalCmp(number, arrived) === -1) return t('withheld.grossBelowNet')
  return null
}
