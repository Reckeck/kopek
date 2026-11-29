/** The money of an automation card's action or run (`CardMoney`), as the mock card and journal give it. */

import { txLegs, txMeta } from '@/shared/lib/transactions'

export const noMoney = (): CardMoney => ({
  amount: null,
  currency: null,
  from_store: null,
  to_store: null,
  from_contact: null,
  to_contact: null,
  category: null,
})

/** An account field: `{ store: id }` or a bare store id (the templates write that). */
export function storeOf(value: unknown): string | null {
  if (typeof value === 'string') return value || null
  return (value as { store?: string } | null)?.store ?? null
}

/** A transfer's side that is a saved contact (Q91). */
export const contactOf = (value: unknown): string | null =>
  (value as { contact?: { contact_id?: string } } | null)?.contact?.contact_id ?? null

/** Where the money leaves, where it comes, how much: by what arrives, else by what leaves. */
export function moneyOf(tx: Transaction): CardMoney {
  const legs = txLegs(tx).filter((leg) => leg.role === 'principal')
  const out = legs.find((leg) => Number(leg.amount) < 0)
  const into = legs.find((leg) => Number(leg.amount) > 0)
  const leg = into ?? out
  return {
    amount: leg ? String(Math.abs(Number(leg.amount))) : null,
    currency: leg ? leg.asset.symbol.toLowerCase() : null,
    from_store: out?.store_id ?? null,
    to_store: into?.store_id ?? null,
    from_contact: 'transfer' in tx ? contactOf(tx.transfer.from) : null,
    to_contact: 'transfer' in tx ? contactOf(tx.transfer.to) : null,
    category: txMeta(tx).categories[0] ?? null,
  }
}
