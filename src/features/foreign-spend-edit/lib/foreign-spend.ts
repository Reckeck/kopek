import { i18n } from '@/shared/config/i18n'
import { type FieldError, decimal } from '@/shared/lib/form'

/** The most a conversion fee can be, in percent. */
export const MAX_FEE_PERCENT = 100

/** «Оплата в другой валюте» as the dialog edits it: a lower-case currency code and the fee as a plain decimal; blank = none. */
export interface ForeignSpendForm {
  currency: string
  feePercent: string
}

export type ForeignSpendField = 'feePercent'

export const foreignSpendFormOf = (setting: ForeignSpend | null | undefined): ForeignSpendForm => ({
  currency: setting?.currency ?? '',
  feePercent: setting?.fee_percent ?? '',
})

/** What is wrong (said on save under the field, rule 13): the fee is a number from 0 to 100. */
export function foreignSpendErrors(form: ForeignSpendForm): Record<ForeignSpendField, FieldError> {
  const raw = form.feePercent.trim().replace(',', '.')
  if (raw === '') return { feePercent: null }
  const bad = decimal(raw)
  if (bad) return { feePercent: bad }
  const value = Number(raw)
  return {
    feePercent:
      value < 0 || value > MAX_FEE_PERCENT ? i18n.global.t('validation.range', { min: 0, max: MAX_FEE_PERCENT }) : null,
  }
}

/** The setting the core stores; `null` (nothing set) when both are blank, which clears it. */
export function foreignSpendOfForm(form: ForeignSpendForm): ForeignSpend | null {
  const currency = form.currency.trim().toLowerCase()
  const fee = form.feePercent.trim().replace(',', '.')
  if (!currency && !fee) return null
  return { ...(currency ? { currency } : {}), ...(fee ? { fee_percent: fee } : {}) }
}
