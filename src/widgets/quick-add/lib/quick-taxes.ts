import { i18n } from '@/shared/config/i18n'
import { decimalAdd, decimalCmp, parseDecimal } from '@/shared/lib/decimal'
import { amountsFromPercents, percentFromAmount, taxesFitTotal } from '@/shared/lib/purchase-tax'

/**
 * «Налоги по чеку» of a payment (receipt-tax-cashback M3): the tax lines of «Ещё». A line is typed as a percent or as
 * an amount, whichever the user touched last (`byPercent`); the other side follows live. The backend stores the amount.
 */
export interface PurchaseTaxDraft {
  kind: PurchaseTaxKind
  label: string
  percent: string
  amount: string
  basis: TaxBasis
  /** `true`: the percent was typed and the amount follows it; `false`: the amount was typed. */
  byPercent: boolean
}

export const PURCHASE_TAX_KINDS: readonly PurchaseTaxKind[] = ['vat', 'sales_tax', 'service_charge', 'other']

export function emptyTaxDraft(kind: PurchaseTaxKind = 'vat'): PurchaseTaxDraft {
  return {
    kind,
    label: '',
    percent: '',
    amount: '',
    basis: kind === 'service_charge' ? 'on_top' : 'included',
    byPercent: true,
  }
}

/** A stored line as a draft: a line that kept its percent stays typed by percent. */
export function draftFromTax(tax: PurchaseTax): PurchaseTaxDraft {
  return {
    kind: tax.kind,
    label: tax.label,
    percent: tax.percent ?? '',
    amount: tax.amount,
    basis: tax.basis,
    byPercent: tax.percent != null,
  }
}

/**
 * The lines with the untyped side filled in: the amount of a percent line (the core's rule, shared with the form),
 * the percent of an amount line. Blank or unreadable input leaves the other side blank.
 */
export function settleDrafts(total: string, drafts: PurchaseTaxDraft[], places: number): PurchaseTaxDraft[] {
  const byPercent = drafts.filter((draft) => draft.byPercent)
  const amounts = amountsFromPercents(
    total,
    byPercent.map((draft) => ({ percent: parseDecimal(draft.percent) ?? '', basis: draft.basis })),
    places,
  )
  const settled = drafts.map((draft) => {
    if (!draft.byPercent) return draft
    const amount = amounts[byPercent.indexOf(draft)]
    return { ...draft, amount: draft.percent.trim() === '' || amount === null ? '' : amount }
  })
  return settled.map((draft, index) => {
    if (draft.byPercent) return draft
    const others = settled.filter((other, at) => at !== index && other.basis === 'on_top' && parseDecimal(other.amount))
    const percent = percentFromAmount(
      total,
      parseDecimal(draft.amount) ?? '',
      draft.basis,
      others.map((other) => other.amount),
    )
    return { ...draft, percent: percent ?? '' }
  })
}

/** The lines the backend takes: the filled ones, amounts as typed or computed. A line without an amount is dropped. */
export function taxesOf(total: string, drafts: PurchaseTaxDraft[], places: number): PurchaseTax[] {
  return settleDrafts(total, drafts, places)
    .filter((draft) => draft.amount.trim() !== '')
    .map((draft) => ({
      kind: draft.kind,
      label: draft.label.trim(),
      ...(draft.percent.trim() !== '' && draft.byPercent
        ? { percent: parseDecimal(draft.percent) ?? draft.percent }
        : {}),
      amount: parseDecimal(draft.amount) ?? draft.amount,
      basis: draft.basis,
    }))
}

/** What is wrong in the tax lines (said on save under the field, rule 13): an unreadable or negative number, a sum over the total. */
export function taxesError(total: string, drafts: PurchaseTaxDraft[], places: number): string | null {
  const t = i18n.global.t
  const settled = settleDrafts(total, drafts, places)
  for (const draft of settled) {
    const typed = draft.byPercent ? draft.percent : draft.amount
    if (typed.trim() === '') continue
    const number = parseDecimal(typed)
    if (number === null) return t('purchaseTax.number')
    if (decimalCmp(number, '0') === -1) return t('purchaseTax.negative')
  }
  const amounts = settled
    .map((draft) => parseDecimal(draft.amount))
    .filter((amount): amount is string => amount !== null)
  const sum = amounts.reduce<string | null>((acc, amount) => (acc === null ? null : decimalAdd(acc, amount)), '0')
  if (sum !== null && parseDecimal(total) && !taxesFitTotal(total, amounts)) return t('purchaseTax.overTotal')
  return null
}
