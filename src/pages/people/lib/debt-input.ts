import { localDay, toIsoTimestamp } from '@/shared/lib/datetime'

/** «Я дал» lends money out, «Я взял» borrows it in (board 849307). */
export type DebtDirection = 'lend' | 'borrow'

/** What one debt operation with a person writes: a transfer between my wallet and them, marked as a debt. */
export interface DebtDraft {
  effect: DebtEffect
  storeId: string
  contactId: string
  asset: AssetRef
  amount: string
  /** `YYYY-MM-DD`; blank or today: now. */
  day: string
  note?: string
}

/** Money leaves my wallet when I lend or pay back; it comes in when I borrow or am paid back. */
const OUTGOING: Record<DebtEffect, boolean> = { lend: true, repay: true, borrow: false, collect: false }

/**
 * The return that settles a debt (board 849569): they owe me (`owed > 0`) — they pay back, I collect; I owe them —
 * I repay.
 */
export function returnEffect(owed: number): DebtEffect {
  return owed < 0 ? 'repay' : 'collect'
}

/** The moment of a debt operation: now for today, else the day's noon (no zone moves it to a neighbouring day). */
export function debtMoment(day: string, today = localDay()): string | null {
  return !day || day === today ? null : toIsoTimestamp(`${day}T12:00`)
}

/** The backend input of a debt operation: a transfer from the wallet to the person or back, with its debt effect. */
export function debtTransferInput(draft: DebtDraft, today = localDay()): TransactionInput {
  const wallet: AccountRef = { store: draft.storeId }
  const person: AccountRef = { contact: { contact_id: draft.contactId, account_id: null } }
  const outgoing = OUTGOING[draft.effect]
  return {
    type: 'transfer',
    common: {
      timestamp: debtMoment(draft.day, today),
      comment: (draft.note ?? '').trim(),
      categories: [],
      flow_id: null,
      contact_id: draft.contactId,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
    },
    from: outgoing ? wallet : person,
    to: outgoing ? person : wallet,
    asset: {
      symbol: draft.asset.symbol,
      name: draft.asset.name,
      coingecko_id: draft.asset.coingecko_id,
      chain: draft.asset.chain,
      contract: draft.asset.contract,
    },
    amount: draft.amount.trim(),
    fee: null,
    network: null,
    tx_hash: null,
    debt: draft.effect,
  }
}

/** The wallet a return starts on (board 849569 opens with one picked): the first one bound to the debt's currency. */
export function walletFor(nodes: readonly StoreTreeNode[], symbol: string): string {
  const wanted = symbol.toUpperCase()
  const bound = nodes.find((node) => {
    const binding = node.store.binding
    return typeof binding === 'object' && 'asset' in binding && binding.asset.symbol.toUpperCase() === wanted
  })
  return bound?.store.id ?? ''
}
