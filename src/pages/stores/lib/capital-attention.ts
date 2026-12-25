import { liveRoots, looseDeposits } from '@/entities/store'

/**
 * «Требует внимания» of «Капитал» (owner, 27.11; Q37): what makes the figures above less true, from data the app
 * already has. Shown only when something is listed.
 */
export type AttentionItem =
  /** Property not revalued for a while (its newest operation is old). */
  | { kind: 'stale'; storeId: string; name: string; months: number | null }
  /** Prices and rates were not refreshed lately (`asOf` = when they were, `null` = never). */
  | { kind: 'rates'; asOf: string | null }
  /** The last read of a followed address or exchange failed. */
  | { kind: 'syncFailed'; storeId: string; name: string; error: string | null }
  /** An account holds something without a price, or a followed address was never read. */
  | { kind: 'unknown'; storeId: string; name: string; assets: string[] }
  /** A «вклад» kept as an account of its own: no interest until it is moved under a bank (owner 07.12). */
  | { kind: 'looseDeposit'; storeId: string; name: string; currency: string | undefined }
  /** The crypto module's risk rules found something that still holds (spec crypto-risks, D5): one row, the block has the rest. */
  | { kind: 'cryptoRisks'; count: number; danger: number }

/** Property counts as not revalued after this many months. */
export const STALE_VALUATION_MONTHS = 6
/** Prices and rates count as old after this many hours. */
export const RATES_OLD_HOURS = 48

const MONTH_MS = 30.44 * 24 * 3600_000

function walk(nodes: readonly StoreTreeNode[]): StoreTreeNode[] {
  return nodes.filter((node) => !node.store.archived).flatMap((node) => [node, ...walk(node.children)])
}

/** Top-level property whose newest operation is older than the limit (or that has none). */
export function staleValuations(roots: StoreTreeNode[], now: number): AttentionItem[] {
  return liveRoots(roots)
    .filter((node) => node.store.kind === 'property' && Number(node.subtree_base) !== 0)
    .flatMap((node) => {
      const at = node.last_tx_at ? Date.parse(node.last_tx_at) : Number.NaN
      const months = Number.isNaN(at) ? null : Math.floor((now - at) / MONTH_MS)
      if (months !== null && months < STALE_VALUATION_MONTHS) return []
      return [{ kind: 'stale' as const, storeId: node.store.id, name: node.store.name, months }]
    })
}

/** Deposits kept as top-level accounts: «Перенести» puts each under a bank. */
export function looseDepositItems(roots: StoreTreeNode[]): AttentionItem[] {
  return looseDeposits(roots).map((node) => ({
    kind: 'looseDeposit' as const,
    storeId: node.store.id,
    name: node.store.name,
    currency: node.store.currency,
  }))
}

/** Accounts holding a non-zero amount of something that is worth nothing in the base currency: no price for it. */
export function unpricedAccounts(roots: StoreTreeNode[]): AttentionItem[] {
  return walk(liveRoots(roots)).flatMap((node) => {
    // A parent's balances repeat its sub-accounts': only what the account holds itself counts here.
    const own = node.children.length ? [] : node.balances
    const assets = own
      .filter((balance) => Number(balance.quantity) !== 0 && Number(balance.value_base) === 0)
      .map((balance) => balance.asset.symbol)
    return assets.length ? [{ kind: 'unknown' as const, storeId: node.store.id, name: node.store.name, assets }] : []
  })
}

/** Prices and rates older than the limit while something needs them; never refreshed counts too. */
export function ratesOld(asOf: string | null | undefined, needsRates: boolean, now: number): AttentionItem[] {
  if (!needsRates || asOf === undefined) return []
  const at = asOf ? Date.parse(asOf) : Number.NaN
  if (!Number.isNaN(at) && now - at < RATES_OLD_HOURS * 3600_000) return []
  return [{ kind: 'rates', asOf: asOf ?? null }]
}

/** Followed addresses and exchanges whose last read failed, or that were never read while reading is allowed. */
export function syncProblems(
  accounts: readonly CryptoAccountView[],
  status: CryptoSyncStatus | undefined,
): AttentionItem[] {
  if (!status) return []
  return accounts.flatMap((account): AttentionItem[] => {
    const state = status.accounts.find((entry) => entry.account_id === account.id)
    if (account.archived || !account.store_id || !state) return []
    if (state.state === 'failed') {
      return [{ kind: 'syncFailed', storeId: account.store_id, name: account.name, error: state.error }]
    }
    if (status.consent === true && !state.last_ok_at && state.state !== 'reading') {
      return [{ kind: 'unknown', storeId: account.store_id, name: account.name, assets: [] }]
    }
    return []
  })
}

/** One row for the risks of the crypto module: how many are shown, and how many of them are `danger`. */
export function cryptoRiskItems(view: CryptoRisksView | undefined): AttentionItem[] {
  if (!view || view.findings.length === 0) return []
  const danger = view.findings.filter((finding) => finding.severity === 'danger').length
  return [{ kind: 'cryptoRisks', count: view.findings.length, danger }]
}

/** Whether any account holds something besides the base currency, so its sum depends on prices or rates. */
export function needsRates(roots: StoreTreeNode[], base: string): boolean {
  const code = base.toUpperCase()
  return walk(liveRoots(roots)).some((node) =>
    node.balances.some((balance) => Number(balance.quantity) !== 0 && balance.asset.symbol.toUpperCase() !== code),
  )
}

/** One line per account: a failed read wins over an unknown balance of the same account. */
export function attentionList(items: AttentionItem[]): AttentionItem[] {
  const seen = new Set<string>()
  const ordered = [...items].sort((left, right) => RANK[left.kind] - RANK[right.kind])
  return ordered.filter((item) => {
    const key =
      'storeId' in item
        ? `${item.kind === 'stale' || item.kind === 'looseDeposit' ? item.kind : 'acc'}:${item.storeId}`
        : item.kind
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const RANK: Record<AttentionItem['kind'], number> = {
  syncFailed: 0,
  cryptoRisks: 1,
  unknown: 2,
  rates: 3,
  stale: 4,
  looseDeposit: 5,
}
