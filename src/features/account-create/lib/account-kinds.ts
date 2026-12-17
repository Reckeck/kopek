import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Banknote, CreditCard, Gift, House, KeyRound, Landmark, Link2, Vault } from 'lucide-vue-next'

import type { AreaId } from '@/shared/lib/areas'
import { localDay } from '@/shared/lib/datetime'

/** The choices of «Новый счёт» (boards 388581, 1024267), in the board's order. */
export type NewAccountKind = 'card' | 'cash' | 'deposit' | 'exchange' | 'address' | 'property' | 'loyalty' | 'loan'

export interface NewAccountKindInfo {
  id: NewAccountKind
  /** The board's section: Деньги, Крипто, Имущество и долги. */
  group: 'money' | 'crypto' | 'assets'
  icon: Component
  /** The store kind it creates; none — the kind creates no store here, it opens `to`. */
  kind: StoreKind | null
  /** Where a kind with a flow of its own goes: the page that hosts its dialog. */
  to?: RouteLocationRaw
  /** What the money is for at first («Группа»); none — the kind decides the group itself. */
  purpose: Purpose | null
  /** Whether the shared form asks «Сколько там сейчас»: not for property; a programme and a loan have forms of their own. */
  opening: boolean
}

/** An address is connected in Settings › «Источники данных», where its dialog opens on `connect=address`. */
const ADDRESS_FLOW: RouteLocationRaw = { name: 'settings', query: { section: 'sources', connect: 'address' } }

export const NEW_ACCOUNT_KINDS: readonly NewAccountKindInfo[] = [
  { id: 'card', group: 'money', icon: CreditCard, kind: 'bank', purpose: 'everyday', opening: true },
  { id: 'cash', group: 'money', icon: Banknote, kind: 'cash', purpose: 'everyday', opening: true },
  { id: 'deposit', group: 'money', icon: Vault, kind: 'bank', purpose: 'savings', opening: true },
  { id: 'exchange', group: 'crypto', icon: KeyRound, kind: 'exchange', purpose: 'investment', opening: false },
  { id: 'address', group: 'crypto', icon: Link2, kind: null, to: ADDRESS_FLOW, purpose: null, opening: false },
  { id: 'property', group: 'assets', icon: House, kind: 'property', purpose: null, opening: false },
  { id: 'loyalty', group: 'assets', icon: Gift, kind: 'loyalty', purpose: null, opening: false },
  { id: 'loan', group: 'assets', icon: Landmark, kind: 'liability', purpose: null, opening: false },
]

/** The kinds an area owns: a vehicle or a home is the «Имущество» module's to create; the accounts that exist stay (D2). */
const KIND_AREAS: Readonly<Partial<Record<NewAccountKind, AreaId>>> = { property: 'property' }

/** Whether «Новый счёт» offers a kind given which areas are on. */
export function kindShown(info: NewAccountKindInfo, on: Readonly<Record<AreaId, boolean>>): boolean {
  const area = KIND_AREAS[info.id]
  return area === undefined || on[area]
}

export const NEW_ACCOUNT_GROUPS = ['money', 'crypto', 'assets'] as const

/** What the form of «Новый счёт — details» (board 388875) holds. */
export interface NewAccountDraft {
  name: string
  amount: string
  currency: string
  purpose: Purpose | null
  /** «На дату» (Q97): the day the opening sum was there, `YYYY-MM-DD`; empty or today — now. */
  at?: string
}

/** «На дату» may not lie ahead (Q97): the i18n key of its error, or `null`. */
export function openingDayError(day: string | undefined, today: string): string | null {
  return day && day > today ? 'newAccount.atFuture' : null
}

/** The opening's `at`: a past day at its local noon (no zone moves it to a neighbouring day), today or none — now. */
export function openingAt(day: string | undefined, today: string): string | undefined {
  if (!day || day >= today) return undefined
  const moment = new Date(`${day}T12:00:00`)
  return Number.isNaN(moment.getTime()) ? undefined : moment.toISOString()
}

/**
 * The `create_store` input of a filled form; the opening sum only when the kind takes one and it is not zero. A money
 * account keeps the chosen currency even at zero (Q72: a bank made in baht reads in baht before its first operation).
 */
export function createStoreInput(
  info: NewAccountKindInfo,
  draft: NewAccountDraft,
  opening: AssetRef | null,
  today = localDay(),
): CreateStoreInput {
  const amount = draft.amount.trim()
  const at = openingAt(draft.at, today)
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
    opening: withOpening ? { asset: opening, amount, ...(at && { at }) } : null,
    card: null,
    currency: info.group === 'money' && info.opening ? draft.currency.trim().toUpperCase() || undefined : undefined,
  }
}
