import { detectDetail } from '@/shared/lib/detect-detail'

import { companyDraftOf } from './company-fields'

/** The own sections of every kind, as the editor keeps them while the kind is switched back and forth. */
export interface KindSections {
  company: CompanyDraft
  person: PersonProfile
  exchanger: ExchangerProfile
}

/** The sections a contact starts the editor with: what it has stored, or empty ones. */
export function kindSections(contact: Contact | null, now = new Date()): KindSections {
  return {
    company: companyDraftOf(contact?.company, now),
    person: { birthday: contact?.person?.birthday ?? undefined },
    exchanger: { platform: contact?.exchanger?.platform ?? '', p2p: contact?.exchanger?.p2p ?? false },
  }
}

/** A draft with only the section of its kind: the others stay as stored (the core keeps them). */
export function withSection(draft: ContactDraft, sections: KindSections): ContactDraft {
  const { company: _company, person: _person, exchanger: _exchanger, ...common } = draft
  if (draft.kind === 'company') return { ...common, company: sections.company }
  if (draft.kind === 'exchanger') return { ...common, exchanger: sections.exchanger }
  return { ...common, person: sections.person }
}

/**
 * The form of the contact editor (board 848944): what `create_contact` / `update_contact` take, with the stored
 * section of the contact's kind when `now` is given (the base of an edit).
 */
export function contactDraft(contact: Contact | null, now?: Date): ContactDraft {
  const draft: ContactDraft = {
    name: contact?.name ?? '',
    kind: contact?.kind ?? 'person',
    note: contact?.note ?? '',
    group: contact?.group ?? '',
    // A deactivated account stays in the vault (operations use it); the editor shows only the live ones.
    accounts: (contact?.accounts ?? []).filter((account) => account.active).map((account) => ({ ...account })),
  }
  return now ? withSection(draft, kindSections(contact, now)) : draft
}

/** A requisite pasted into «+ Реквизит»: its kind and network found from the text (a new one has no id yet). */
export function requisiteFrom(raw: string, label = '', currency: string | null = null): ContactAccount {
  const found = detectDetail(raw)
  return {
    id: '',
    group: null,
    label: label.trim(),
    kind: found.kind,
    value: found.value,
    currency,
    network: found.network,
    active: true,
  }
}

/** The token standard a transfer on a network goes by («USDT, TRC20»); the network's own name elsewhere. */
const STANDARD: Partial<Record<Chain, string>> = {
  tron: 'TRC20',
  ethereum: 'ERC20',
  bsc: 'BEP20',
  polygon: 'Polygon',
  solana: 'SPL',
  ton: 'TON',
}

const tail = (value: string) => value.replace(/\s/g, '').slice(-4)

/**
 * A requisite's line title (board 848944): «Тинькофф •• 4412» for a card or an account, «TQ7k…x9Lp» for an address,
 * the value itself otherwise.
 */
export function requisiteTitle(account: ContactAccount): string {
  const value = account.value.trim()
  if (account.kind === 'card' || account.kind === 'account' || account.kind === 'iban') {
    return account.label ? `${account.label} •• ${tail(value)}` : `•• ${tail(value)}`
  }
  if (account.kind === 'crypto_address' && value.length > 12) return `${value.slice(0, 4)}…${value.slice(-4)}`
  return account.label && account.kind === 'other' ? account.label : value
}

/** What a requisite's line says under it, before the kind: the currency, and an address's standard. */
export function requisiteDetail(account: ContactAccount, symbol: (code: string) => string): string {
  const currency = account.currency
    ? account.kind === 'crypto_address'
      ? account.currency.toUpperCase()
      : symbol(account.currency)
    : ''
  const standard = account.network && account.network !== 'fiat' ? (STANDARD[account.network] ?? account.network) : ''
  return [currency, standard].filter(Boolean).join(', ')
}

/** The groups the contacts are filed under, without repeats, in order. */
export function contactGroups(contacts: readonly Contact[]): string[] {
  return [...new Set(contacts.map((contact) => contact.group.trim()).filter(Boolean))].sort((left, right) =>
    left.localeCompare(right),
  )
}
