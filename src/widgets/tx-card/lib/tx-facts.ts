import { accountContactId, accountStoreId, txKind, txMeta, txRouteSides, txStoreId } from '@/shared/lib/transactions'

/** One key–value row of the card: the label's i18n key and the value as text. */
export interface TxFact {
  key: 'account' | 'from' | 'to' | 'category' | 'payee' | 'payer' | 'contact' | 'note'
  value: string
}

/** The names the rows need, from the list's context. */
export interface TxFactNames {
  storeName: (id: string) => string
  contactName: (id: string) => string
  categoriesName: (keys: readonly string[]) => string
  sideLabel: (side: AccountRef) => string
}

/** `Тинькофф › Карта` reads `Тинькофф · Карта` on the card (board 438825). */
const walletName = (names: TxFactNames, id: string) => names.storeName(id).replaceAll(' › ', ' · ')

/**
 * The card's rows (board 438825): `Счёт`, `Категория`, `Кому`, `Заметка` of a spending — only those
 * that have a value. An income says who paid (`От кого`); a move and an exchange name both ends
 * (`Откуда`, `Куда`); a counterparty the sides do not name follows as `Контакт`.
 */
export function txFacts(tx: Transaction, names: TxFactNames): TxFact[] {
  const kind = txKind(tx)
  const meta = txMeta(tx)
  const { from, to } = txRouteSides(tx)
  const label = (side: AccountRef) => {
    const store = accountStoreId(side)
    if (store) return walletName(names, store)
    const contact = accountContactId(side)
    return contact ? names.contactName(contact) : names.sideLabel(side)
  }
  const facts: TxFact[] = []
  const add = (key: TxFact['key'], value: string | null | undefined) => {
    if (value?.trim()) facts.push({ key, value: value.trim() })
  }
  const named = new Set<string>()
  if (from && to && (kind === 'transfer' || kind === 'convert' || (accountStoreId(from) && accountStoreId(to)))) {
    add('from', label(from))
    add('to', label(to))
    for (const side of [from, to]) named.add(accountContactId(side) ?? '')
  } else {
    const own = txStoreId(tx)
    if (own) add('account', walletName(names, own))
    if (meta.categories.length) add('category', names.categoriesName(meta.categories))
    const far = [to, from].find((side) => side && !accountStoreId(side))
    if (far) {
      add(kind === 'topup' ? 'payer' : 'payee', label(far))
      named.add(accountContactId(far) ?? '')
    }
  }
  if (meta.contact_id && !named.has(meta.contact_id))
    add(kind === 'topup' ? 'payer' : kind === 'payment' ? 'payee' : 'contact', names.contactName(meta.contact_id))
  add('note', meta.comment)
  return dedupe(facts)
}

/** A key said twice (a payee and a contact of a spending) keeps the first. */
function dedupe(facts: TxFact[]): TxFact[] {
  const seen = new Set<string>()
  return facts.filter((fact) => {
    if (fact.key === 'category') return true
    if (seen.has(fact.key)) return false
    seen.add(fact.key)
    return true
  })
}
