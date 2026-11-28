import type { Component } from 'vue'
import { Banknote, CreditCard, Gift, House, KeyRound, Landmark, Link2, Vault } from 'lucide-vue-next'

/** The choices of «Новый счёт» (boards 388581, 1024267), in the board's order. */
export type NewAccountKind = 'card' | 'cash' | 'deposit' | 'exchange' | 'address' | 'property' | 'loyalty' | 'loan'

export interface NewAccountKindInfo {
  id: NewAccountKind
  /** The board's section: Деньги, Крипто, Имущество и долги. */
  group: 'money' | 'crypto' | 'assets'
  icon: Component
  /** The store kind it creates; none — the kind has a flow of its own, not built yet. */
  kind: StoreKind | null
  /** What the money is for at first («Группа»); none — the kind decides the group itself. */
  purpose: Purpose | null
  /** Whether it starts with money on it («Сколько там сейчас»): not for property and loans (the core refuses). */
  opening: boolean
}

export const NEW_ACCOUNT_KINDS: readonly NewAccountKindInfo[] = [
  { id: 'card', group: 'money', icon: CreditCard, kind: 'bank', purpose: 'everyday', opening: true },
  { id: 'cash', group: 'money', icon: Banknote, kind: 'cash', purpose: 'everyday', opening: true },
  { id: 'deposit', group: 'money', icon: Vault, kind: 'bank', purpose: 'savings', opening: true },
  { id: 'exchange', group: 'crypto', icon: KeyRound, kind: null, purpose: null, opening: false },
  { id: 'address', group: 'crypto', icon: Link2, kind: null, purpose: null, opening: false },
  { id: 'property', group: 'assets', icon: House, kind: 'property', purpose: null, opening: false },
  { id: 'loyalty', group: 'assets', icon: Gift, kind: 'loyalty', purpose: null, opening: true },
  { id: 'loan', group: 'assets', icon: Landmark, kind: 'liability', purpose: null, opening: false },
]

export const NEW_ACCOUNT_GROUPS = ['money', 'crypto', 'assets'] as const

/** What the form of «Новый счёт — details» (board 388875) holds. */
export interface NewAccountDraft {
  name: string
  amount: string
  currency: string
  purpose: Purpose | null
}

/**
 * The `create_store` input of a filled form; the opening sum only when the kind takes one and it is not zero. A money
 * account keeps the chosen currency even at zero (Q72: a bank made in baht reads in baht before its first operation).
 */
export function createStoreInput(
  info: NewAccountKindInfo,
  draft: NewAccountDraft,
  opening: AssetRef | null,
): CreateStoreInput {
  const amount = draft.amount.trim()
  const withOpening = info.opening && opening && amount !== '' && Number(amount) !== 0
  return {
    name: draft.name.trim(),
    kind: info.kind ?? 'bank',
    color: '',
    note: '',
    parent_id: null,
    sub_type: null,
    binding: null,
    purpose: draft.purpose,
    liability: null,
    contact_id: null,
    custody: null,
    property: null,
    secured_by: null,
    provider: null,
    margin: null,
    opening: withOpening ? { asset: opening, amount } : null,
    card: null,
    currency: info.group === 'money' && info.opening ? draft.currency.trim().toUpperCase() || undefined : undefined,
  }
}
