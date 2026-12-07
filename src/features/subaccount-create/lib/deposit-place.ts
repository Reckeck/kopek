import { type FieldError, integerInRange, required } from '@/shared/lib/form'
import { MAX_TERM_MONTHS, rateError, topupTooLong } from '@/entities/store'
import { fiatRef } from '@/shared/lib/asset-ref'

import { emptyTermsDraft, type SubAccountTermsDraft, subAccountTerms } from './sub-account'

/** What a deposit under a bank may be. */
export type DepositKind = 'savings' | 'deposit' | 'pds'
export const DEPOSIT_KINDS: readonly DepositKind[] = ['savings', 'deposit', 'pds']

/** «Банк»: one of the vault's banks, or a new one whose name is typed in place. */
export interface BankChoice {
  bankId: string
  fresh: boolean
  name: string
}

/** Where a deposit sits and on what terms: shared by «Вклад или накопительный» and «Перенести в банк». */
export interface DepositPlaceDraft {
  subType: DepositKind
  bank: BankChoice
  terms: SubAccountTermsDraft
}

/** A new form: a savings account, the vault's only bank preselected; no bank at all — a new one is typed. */
export function emptyDepositPlace(banks: readonly StoreTreeNode[], today: string): DepositPlaceDraft {
  const only = banks.length === 1 ? banks[0].store.id : ''
  return {
    subType: 'savings',
    bank: { bankId: only, fresh: banks.length === 0, name: '' },
    terms: emptyTermsDraft(today),
  }
}

/** R5 of the core (`ensure_unique_name`): a name is taken among siblings ignoring case and surrounding spaces. */
export function nameTaken(siblings: readonly string[], name: string): boolean {
  const wanted = name.trim().toLowerCase()
  return siblings.some((sibling) => sibling.trim().toLowerCase() === wanted)
}

/** The first free of `base`, `base 2`, `base 3`… among `siblings`: the name of an account whose name is left empty. */
export function freeName(siblings: readonly string[], base: string): string {
  for (let index = 2, name = base; ; name = `${base} ${index++}`) if (!nameTaken(siblings, name)) return name
}

/** The names a new account under the form's bank competes with: the bank's sub-accounts; a new bank has none. */
export function bankSiblings(roots: readonly StoreTreeNode[], bank: BankChoice): string[] {
  if (bank.fresh) return []
  return roots.find((node) => node.store.id === bank.bankId)?.children.map((child) => child.store.name) ?? []
}

/** The messages of the shared fields: the top-up window's, and a new bank whose name an account already has. */
export interface DepositPlaceMessages {
  tooLong: string
  bankTaken: string
}

/** The errors of the shared fields; `roots` are the vault's top-level accounts a new bank's name competes with. */
export function depositPlaceErrors(
  draft: DepositPlaceDraft,
  roots: readonly StoreTreeNode[],
  messages: DepositPlaceMessages,
): Record<'bank' | 'rate' | 'months' | 'topup', FieldError> {
  const deposit = draft.subType === 'deposit'
  const bank = draft.bank
  const rootNames = roots.map((node) => node.store.name)
  const tooLong = messages.tooLong
  return {
    bank: bank.fresh
      ? (required(bank.name.trim()) ?? (nameTaken(rootNames, bank.name) ? messages.bankTaken : null))
      : required(bank.bankId),
    rate: draft.terms.rate.trim() ? rateError(draft.terms.rate) : null,
    months: deposit ? integerInRange(draft.terms.months, 1, MAX_TERM_MONTHS) : null,
    topup: deposit && topupTooLong(draft.terms.topupMonths, Number(draft.terms.months) || null) ? tooLong : null,
  }
}

/** The `DepositTerms` of the place; none while no rate is given («Проценты» then offers «Указать ставку»). */
export function depositPlaceTerms(draft: DepositPlaceDraft, today: string): DepositTerms | null {
  return subAccountTerms({ name: '', subType: draft.subType, currency: '', terms: draft.terms }, today)
}

/** The `create_store` input of a bank typed in place, kept in `currency`. */
export function newBankInput(name: string, currency: string): CreateStoreInput {
  return {
    name: name.trim(),
    kind: 'bank',
    color: '',
    note: '',
    parent_id: null,
    sub_type: null,
    binding: null,
    purpose: 'everyday',
    liability: null,
    contact_id: null,
    custody: null,
    property: null,
    secured_by: null,
    provider: null,
    margin: null,
    opening: null,
    card: null,
    currency: currency.trim().toUpperCase() || undefined,
  }
}

/** What «Вклад или накопительный» adds to the place: the name, how much is there now and its currency. */
export interface NewDepositDraft extends DepositPlaceDraft {
  name: string
  amount: string
  currency: string
}

/** The error of «Название»: a typed name the bank already has (`siblings`); an empty one takes a free default. */
export function depositNameError(draft: NewDepositDraft, siblings: readonly string[], taken: string): FieldError {
  return draft.name.trim() && nameTaken(siblings, draft.name) ? taken : null
}

/** A «вклад» opened on a past day holds its sum since then (local noon: no zone moves it to a neighbouring day). */
function openingMoment(draft: NewDepositDraft, today: string): string | undefined {
  const day = draft.subType === 'deposit' ? draft.terms.openedAt : ''
  if (!day || day >= today) return undefined
  const moment = new Date(`${day}T12:00:00`)
  return Number.isNaN(moment.getTime()) ? undefined : moment.toISOString()
}

/** The `create_store` input of the deposit itself under `bankId`; `fallbackName` when the name is left empty. */
export function newDepositInput(
  draft: NewDepositDraft,
  bankId: string,
  fallbackName: string,
  today: string,
): CreateStoreInput {
  const amount = draft.amount.trim()
  const asset = fiatRef(draft.currency)
  const at = openingMoment(draft, today)
  return {
    ...newBankInput(draft.name.trim() || fallbackName, ''),
    parent_id: bankId,
    sub_type: draft.subType,
    binding: { asset },
    purpose: null,
    opening: amount !== '' && Number(amount) !== 0 ? { asset, amount, ...(at && { at }) } : null,
    currency: undefined,
  }
}
