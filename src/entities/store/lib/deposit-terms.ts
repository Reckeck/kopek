import { i18n } from '@/shared/config/i18n'
import { parseDecimal } from '@/shared/lib/decimal'
import { decimal, type FieldError, firstError, required } from '@/shared/lib/form'

/**
 * The terms of a savings account, term deposit or ПДС (`DepositTerms`, `set_deposit_terms`): the core keeps them only on
 * these sub-accounts of a bank, its rates are a history (a new rate is a new row from its day), a rate is 0…100 %.
 */
export const DEPOSIT_SUB_TYPES: readonly SubType[] = ['savings', 'deposit', 'pds']
export const CAPITALIZATIONS: readonly Capitalization[] = ['monthly', 'daily', 'at_end', 'none']
export const INCOME_BRACKETS: readonly IncomeBracket[] = ['low', 'mid', 'high']
/** The longest term a deposit form takes, months. */
export const MAX_TERM_MONTHS = 120

/** Whether a template or account takes interest terms. */
export function isDepositSubType(subType: SubType | '' | null | undefined): boolean {
  return Boolean(subType) && DEPOSIT_SUB_TYPES.includes(subType as SubType)
}

/** Whether the core keeps interest terms on this account (`plan_deposit_terms`). */
export function takesDepositTerms(store: Pick<Store, 'kind' | 'sub_type'>): boolean {
  return store.kind === 'bank' && isDepositSubType(store.sub_type)
}

/** The account's terms, or the empty ones the core reads in their place (monthly capitalization, no rate). */
export function depositTermsOf(store: Pick<Store, 'deposit'>): DepositTerms {
  return (
    store.deposit ?? {
      rates: [],
      capitalization: 'monthly',
      opened_at: null,
      term_months: null,
      auto_accrue: false,
      pds: null,
    }
  )
}

/** A rate as the core stores it: a dot, no spaces (`16,5` → `16.5`). */
export function rateValue(value: string): string {
  return parseDecimal(value) ?? value.trim()
}

/** The history with a rate from `from` on: a rate of the same day is replaced, the rows stay oldest first. */
export function withRate(rates: RatePeriod[], from: string, rate: string): RatePeriod[] {
  return [...rates.filter((period) => period.from !== from), { from, rate: rateValue(rate) }].sort((left, right) =>
    left.from.localeCompare(right.from),
  )
}

/** The rate in force on `day` (`YYYY-MM-DD`): the last row from that day or before. */
export function rateOn(rates: RatePeriod[], day: string): RatePeriod | null {
  return (
    [...rates]
      .filter((period) => period.from <= day)
      .sort((left, right) => left.from.localeCompare(right.from))
      .at(-1) ?? null
  )
}

/** A rate field: required, a number, 0…100 % (the core refuses the rest). */
export function rateError(value: string): FieldError {
  const error = firstError(required(value), decimal(value))
  if (error) return error
  const rate = Number(parseDecimal(value))
  return rate < 0 || rate > 100 ? i18n.global.t('validation.range', { min: 0, max: 100 }) : null
}
