import { type LoanTermsDraft, loanFields } from '@/features/loan-edit/@x/account-create'
import { fiatRef } from '@/shared/lib/asset-ref'

import { openingAt } from './account-kinds'

/** What «Кредит или ипотека» of «Новый счёт» holds: the name, what is owed today and since when, the terms. */
export interface NewLoanDraft {
  name: string
  /** «Сколько должен сейчас»: typed as a positive sum; the core books it as a debt. */
  amount: string
  currency: string
  /** «На дату»: the day the debt was that, `YYYY-MM-DD`; empty or today — now. */
  at: string
  terms: LoanTermsDraft
}

/** Whether a debt above zero is typed: «На дату» is asked and the opening is sent only then. */
export function owesNow(draft: Pick<NewLoanDraft, 'amount'>): boolean {
  return Number(draft.amount.trim().replace(',', '.')) > 0
}

/** The `create_store` input of a loan; `fallbackName` when the name is left empty. */
export function newLoanInput(draft: NewLoanDraft, fallbackName: string, today: string): CreateStoreInput {
  const currency = draft.currency.trim().toUpperCase()
  const at = openingAt(draft.at, today)
  const amount = draft.amount.trim().replace(',', '.')
  return {
    name: draft.name.trim() || fallbackName,
    kind: 'liability',
    color: '',
    note: '',
    parent_id: null,
    sub_type: null,
    binding: null,
    purpose: null,
    custody: null,
    property: null,
    provider: null,
    margin: null,
    card: null,
    currency: currency || undefined,
    opening: owesNow(draft) ? { asset: fiatRef(currency), amount, ...(at && { at }) } : null,
    ...loanFields(draft.terms),
  }
}
