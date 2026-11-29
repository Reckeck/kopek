import { DEFAULT_TERM_MONTHS, isDepositSubType, rateValue } from '@/entities/store'
import { fiatRef } from '@/shared/lib/asset-ref'

/** Q69 «Условия» of a new savings account, deposit or ПДС: the first rate and the rest of `DepositTerms`. */
export interface SubAccountTermsDraft {
  rate: string
  capitalization: Capitalization
  /** A deposit: the day it opens (the first rate runs from it) and its months. */
  openedAt: string
  months: string
  /** A deposit's top-up window (Q99): `null` no limit, `0` none, `N` months from the opening. */
  topupMonths: number | null
  autoAccrue: boolean
  /** Q110: the day the bank pays the interest; `null` — the 1st. */
  interestDay: InterestDay | null
  /** A ПДС: the first contribution and the income bracket. */
  pdsFirst: string
  bracket: IncomeBracket
}

/** What the form of «Новый субсчёт» holds: the name, the template, for a money template its currency, the terms. */
export interface SubAccountDraft {
  name: string
  subType: SubType | ''
  currency: string
  terms: SubAccountTermsDraft
}

/** The terms a new form starts with: no rate, monthly capitalization, today, a deposit closing in 12 months (Q95). */
export function emptyTermsDraft(today: string): SubAccountTermsDraft {
  return {
    rate: '',
    capitalization: 'monthly',
    openedAt: today,
    months: String(DEFAULT_TERM_MONTHS),
    topupMonths: null,
    autoAccrue: false,
    interestDay: null,
    pdsFirst: today,
    bracket: 'low',
  }
}

/**
 * The `DepositTerms` the new sub-account starts with; none for a template without terms or with no rate given (its
 * «Проценты» then offers «Указать ставку»). The first rate runs from a deposit's opening, else from `today`.
 */
export function subAccountTerms(draft: SubAccountDraft, today: string): DepositTerms | null {
  const terms = draft.terms
  if (!isDepositSubType(draft.subType) || !terms.rate.trim()) return null
  const deposit = draft.subType === 'deposit'
  const months = deposit && terms.months.trim() ? Number(terms.months) : null
  return {
    rates: [{ from: deposit && terms.openedAt ? terms.openedAt : today, rate: rateValue(terms.rate) }],
    capitalization: terms.capitalization,
    opened_at: deposit && terms.openedAt ? terms.openedAt : null,
    term_months: months,
    ...(deposit && terms.topupMonths != null ? { topup_months: terms.topupMonths } : {}),
    auto_accrue: terms.autoAccrue,
    ...(terms.interestDay ? { interest_day: terms.interestDay } : {}),
    pds:
      draft.subType === 'pds' && terms.pdsFirst
        ? { first_contribution_at: terms.pdsFirst, income_bracket: terms.bracket }
        : null,
  }
}

/**
 * The templates the form offers under a wallet of `kind` (`WalletCatalog`, from `StoreKind::sub_types`): the market
 * accounts of an exchange fill their binding themselves, the money ones are bound to one currency. A token is bound to
 * a coin on one network and a pair to two assets — the crypto sync makes those, so the form leaves them out. Cash is
 * one wallet that holds every currency (owner, 27.11), so it offers no pockets.
 */
export function subAccountTemplates(catalog: WalletCatalog | undefined, kind: StoreKind): SubTypeInfo[] {
  const info = catalog?.kinds.find((entry) => entry.kind === kind)
  if (!info || kind === 'crypto' || kind === 'cash') return []
  return info.sub_types.filter((entry) => entry.shape !== 'pair')
}

/** Whether the template is bound to one currency (a card, a deposit, a pocket). */
export function takesCurrency(template: SubTypeInfo | undefined): boolean {
  return template?.shape === 'asset'
}

/** The `create_store` input of a filled form: the parent's kind, the template, its binding; the rest by default. */
export function subAccountInput(parent: Store, draft: SubAccountDraft, template: SubTypeInfo): CreateStoreInput {
  return {
    name: draft.name.trim(),
    kind: parent.kind,
    color: '',
    note: '',
    parent_id: parent.id,
    sub_type: template.sub_type,
    binding: takesCurrency(template) ? { asset: fiatRef(draft.currency) } : null,
    purpose: null,
    liability: null,
    contact_id: null,
    custody: null,
    property: null,
    secured_by: null,
    provider: null,
    margin: null,
    opening: null,
    card: null,
  }
}
