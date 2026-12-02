/**
 * The editable values of «Ставки и сроки» per regime (board «Tax rates and deadlines»): a percent, a sum in roubles or
 * the advance day. The dates are shown, not edited here.
 */
export type RateKind = 'percent' | 'money' | 'day'
export type RateKey = Exclude<keyof TaxYear, 'checked_on'> | 'reserve_percent' | 'npd_deduction_left'

export interface RateField {
  key: RateKey
  label: string
  kind: RateKind
}

export function rateFields(regime: TaxRegime): RateField[] {
  if (regime === 'npd')
    return [
      { key: 'npd_individual_rate', label: 'taxSettings.npd.individual', kind: 'percent' },
      { key: 'npd_company_rate', label: 'taxSettings.npd.company', kind: 'percent' },
      { key: 'npd_income_limit', label: 'taxSettings.npd.limit', kind: 'money' },
      { key: 'npd_deduction_left', label: 'taxSettings.npd.deduction', kind: 'money' },
    ]
  if (regime !== 'usn_income' && regime !== 'usn_income_expense') return []
  return [
    {
      key: regime === 'usn_income' ? 'usn_income_rate' : 'usn_expense_rate',
      label: 'taxSettings.rates.usn',
      kind: 'percent',
    },
    { key: 'fixed_contributions', label: 'taxSettings.year.fixed', kind: 'money' },
    { key: 'extra_rate', label: 'taxSettings.rates.extraRate', kind: 'percent' },
    { key: 'extra_threshold', label: 'taxSettings.rates.threshold', kind: 'money' },
    { key: 'advance_day', label: 'taxSettings.rates.advanceDay', kind: 'day' },
    { key: 'reserve_percent', label: 'taxSettings.reserve.amount', kind: 'percent' },
  ]
}

/** What is left of the НПД deduction when the user has not set it (422-ФЗ ст.12). */
export const NPD_DEDUCTION = '10000'

/** The form's text of each field, from the year's values, the reserve rule and the НПД deduction left. */
export function rateDraft(
  fields: RateField[],
  values: TaxYear,
  reserve: TaxReserve,
  deductionLeft?: string | null,
): Record<string, string> {
  const own = (key: RateKey) => {
    if (key === 'reserve_percent') return reserve.percent
    if (key === 'npd_deduction_left') return deductionLeft ?? NPD_DEDUCTION
    return String(values[key] ?? '')
  }
  return Object.fromEntries(fields.map((field) => [field.key, own(field.key)]))
}

/** The draft applied: the year's values (confirmed by saving) and the reserve rule. */
export function applyRates(
  fields: RateField[],
  draft: Record<string, string>,
  values: TaxYear,
  reserve: TaxReserve,
  normalize: (text: string) => string,
): { values: TaxYear; reserve: TaxReserve; npdDeduction?: string } {
  const next: TaxYear = { ...values }
  let rule = reserve
  let npdDeduction: string | undefined
  for (const field of fields) {
    const text = normalize(draft[field.key] ?? '')
    if (field.key === 'reserve_percent') rule = { ...rule, percent: text }
    else if (field.key === 'npd_deduction_left') npdDeduction = text
    else if (field.kind === 'day') next.advance_day = Number(text)
    else (next as Record<string, unknown>)[field.key] = text
  }
  return { values: next, reserve: rule, npdDeduction }
}
