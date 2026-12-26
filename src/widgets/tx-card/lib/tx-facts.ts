import { accountContactId, accountStoreId, txKind, txMeta, txRouteSides, txStoreId } from '@/shared/lib/transactions'

/** A named entity inside a fact's value: the card links it (LINKS-AUDIT §4, owner P4). */
export interface TxFactLink {
  target: EntityRef
  label: string
  /** Q125: the sum this wallet got of an exchange received on several wallets. */
  part?: { amount: string; currency: string }
}

/**
 * One key–value row of the card: the label's i18n key and the value as text; `links` — the entities the value names
 * (an account, a contact, each category), which the card shows as links instead of the text.
 */
export interface TxFact {
  key: 'account' | 'from' | 'to' | 'category' | 'payee' | 'payer' | 'contact' | 'via' | 'note'
  value: string
  links?: TxFactLink[]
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
 * (`Откуда`, `Куда`); a counterparty the sides do not name follows as `Контакт`, an exchange's as `Через кого` (Q80).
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
  const sideLinks = (side: AccountRef): TxFactLink[] | undefined => {
    const store = accountStoreId(side)
    if (store) return [{ target: { kind: 'store', id: store }, label: walletName(names, store) }]
    const contact = accountContactId(side)
    return contact ? [{ target: { kind: 'contact', id: contact }, label: names.contactName(contact) }] : undefined
  }
  const facts: TxFact[] = []
  const add = (key: TxFact['key'], value: string | null | undefined, links?: TxFactLink[]) => {
    if (value?.trim()) facts.push(links ? { key, value: value.trim(), links } : { key, value: value.trim() })
  }
  const contactLink = (id: string): TxFactLink[] => [{ target: { kind: 'contact', id }, label: names.contactName(id) }]
  const named = new Set<string>()
  if (from && to && (kind === 'transfer' || kind === 'convert' || (accountStoreId(from) && accountStoreId(to)))) {
    add('from', label(from), sideLinks(from))
    const parts = receivedParts(tx, names)
    add('to', parts ? parts.map((part) => part.label).join(', ') : label(to), parts ?? sideLinks(to))
    for (const side of [from, to]) named.add(accountContactId(side) ?? '')
  } else {
    const own = txStoreId(tx)
    if (own)
      add('account', walletName(names, own), [{ target: { kind: 'store', id: own }, label: walletName(names, own) }])
    if (meta.categories.length) {
      const links = meta.categories.map((key) => ({
        target: { kind: 'category', id: key } as EntityRef,
        label: names.categoriesName([key]),
      }))
      add('category', names.categoriesName(meta.categories), links)
    }
    const far = [to, from].find((side) => side && !accountStoreId(side))
    if (far) {
      add(kind === 'topup' ? 'payer' : 'payee', label(far), sideLinks(far))
      named.add(accountContactId(far) ?? '')
    }
  }
  if (meta.contact_id && !named.has(meta.contact_id))
    add(
      kind === 'topup' ? 'payer' : kind === 'payment' ? 'payee' : kind === 'convert' ? 'via' : 'contact',
      names.contactName(meta.contact_id),
      contactLink(meta.contact_id),
    )
  const note = plainText(meta.comment ?? '')
  const saidAbove = facts.some((fact) => fact.key !== 'category' && plainText(fact.value) === note)
  if (!saidAbove) add('note', meta.comment)
  return dedupe(facts)
}

/** A text for comparing: case, runs of spaces and the punctuation at its ends do not tell two texts apart. */
function plainText(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!-]+|[\s.,;:!-]+$/g, '')
}

/** Q125: «Куда» of an exchange received on several wallets — each wallet with its own sum. */
function receivedParts(tx: Transaction, names: TxFactNames): TxFactLink[] | null {
  if (!('convert' in tx) || !tx.convert.to_parts?.length) return null
  const currency = tx.convert.to.asset.symbol
  return tx.convert.to_parts.map((part) => ({
    target: { kind: 'store', id: part.store_id },
    label: walletName(names, part.store_id),
    part: { amount: part.amount, currency },
  }))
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
