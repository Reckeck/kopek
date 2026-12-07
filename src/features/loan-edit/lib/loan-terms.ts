import { isRentedProperty } from '@/entities/store'
import { nonNegativeAmount } from '@/shared/lib/form'

/** The kinds «Кредит или ипотека» offers; a credit card is a sub-account under a bank, made elsewhere. */
export const LOAN_KINDS: readonly LiabilityKind[] = ['mortgage', 'loan', 'installment', 'other']

/** What the loan's terms are asked: the same block at creation and in «Условия» of its page. */
export interface LoanTermsDraft {
  kind: LiabilityKind
  rate: string
  /** «Платёж в месяц», in the loan's currency. */
  payment: string
  dueDay: number | null
  /** The pledged property's account id; empty — none. */
  securedBy: string
  /** «Кому должен»: a contact id; empty — nobody named. */
  contactId: string
}

export const emptyLoanTerms = (kind: LiabilityKind = 'mortgage'): LoanTermsDraft => ({
  kind,
  rate: '',
  payment: '',
  dueDay: null,
  securedBy: '',
  contactId: '',
})

/** The terms a loan already has, as the form shows them. */
export function loanTermsOf(store: Pick<Store, 'liability' | 'secured_by' | 'contact_id'>): LoanTermsDraft {
  const terms = store.liability
  return {
    kind: terms?.kind ?? 'loan',
    rate: terms?.rate ?? '',
    payment: terms?.monthly_payment ?? '',
    dueDay: terms?.due_day ?? null,
    securedBy: store.secured_by ?? '',
    contactId: store.contact_id ?? '',
  }
}

/** The chips of «Что это»: the offered kinds, plus the loan's own when it is none of them (an old credit card). */
export function loanKindChoices(current: LiabilityKind): LiabilityKind[] {
  return LOAN_KINDS.includes(current) ? [...LOAN_KINDS] : [...LOAN_KINDS, current]
}

/** A mortgage is about its flat: the pledge is asked in the open, any other loan keeps it under «Дополнительно». */
export const pledgeUpFront = (kind: LiabilityKind) => kind === 'mortgage'

/** What can be pledged, as the core allows: a live top-level property that is owned, not rented. */
export function pledgeCandidates(roots: readonly StoreTreeNode[]): StoreTreeNode[] {
  return roots
    .filter((node) => node.store.kind === 'property' && !node.store.archived && !isRentedProperty(node.store.property))
    .map((node) => ({ ...node, children: [] }))
}

export function loanTermsErrors(draft: LoanTermsDraft) {
  return { rate: nonNegativeAmount(draft.rate), payment: nonNegativeAmount(draft.payment) }
}

const amountOrNull = (raw: string) => raw.trim().replace(',', '.') || null

/** `LiabilityTerms` of a filled form; `limit` is a credit card's and is kept as it was. */
export function liabilityTerms(draft: LoanTermsDraft, limit: Amount | null = null): LiabilityTerms {
  return {
    kind: draft.kind,
    rate: amountOrNull(draft.rate),
    limit,
    due_day: draft.dueDay,
    monthly_payment: amountOrNull(draft.payment),
  }
}

/** The loan's own fields of `create_store` / `update_store`. */
export function loanFields(draft: LoanTermsDraft, limit: Amount | null = null) {
  return {
    liability: liabilityTerms(draft, limit),
    secured_by: draft.securedBy || null,
    contact_id: draft.contactId || null,
  }
}
