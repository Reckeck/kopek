import type { QuickFormState } from './quick-form'

/** The income kinds quick add offers on a business account (board «Quick add — business income»), activity first. */
export const QUICK_INCOME_KINDS: readonly IncomeKind[] = ['activity', 'refund', 'own_transfer', 'loan']

/** What the form says about the business (ADR 07): the account's flag unless the operation overrides it. */
export function quickBusiness(form: QuickFormState, accountBusiness: boolean): boolean {
  return form.tax?.business ?? accountBusiness
}

/** The form with «Деловая» set; an operation that agrees with its account keeps no override. */
export function withBusiness(form: QuickFormState, business: boolean, accountBusiness: boolean): QuickFormState {
  const { business: _old, ...rest } = form.tax ?? {}
  const tax: TxTax = business === accountBusiness ? rest : { ...rest, business }
  return { ...form, tax: Object.keys(tax).length ? tax : null }
}

/** The form with what an income is; the same kind again clears it (unsorted). */
export function withIncomeKind(form: QuickFormState, kind: IncomeKind): QuickFormState {
  const { income_kind: current, ...rest } = form.tax ?? {}
  const tax: TxTax = current === kind ? rest : { ...rest, income_kind: kind }
  return { ...form, tax: Object.keys(tax).length ? tax : null }
}

/** The reserve a business income would set aside, rounded to roubles; `null` while the reserve is off. */
export function reserveOf(amount: string, reserve: TaxReserve | undefined): number | null {
  if (!reserve?.enabled) return null
  const value = Number(amount)
  return Number.isFinite(value) && value > 0 ? Math.round((value * Number(reserve.percent)) / 100) : null
}

/** The quarter of a local `YYYY-MM-DD…` date, or of today when blank. */
export function quarterOf(timestamp: string): number {
  const month = timestamp ? Number(timestamp.slice(5, 7)) : new Date().getMonth() + 1
  return Math.floor((month - 1) / 3) + 1
}
