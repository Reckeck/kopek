/** What a scheme's row in «Мои» says of its money, as `list_my_automations` reads the live nodes (Q113). */

import { accountCurrency } from '@/shared/lib/account-currency'
import { mockStore } from '../tree'
import { mockAppSettings } from '../vault-data'
import { storeOf } from './card-money'

type SchemeMoney = Pick<MineItem, 'stores' | 'from_store' | 'to_store' | 'amount' | 'asset'>

const currencyOf = (id: string) => mockStore(id)?.currency ?? null
const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')

/** The wallets one node names: a trigger's watched account, an operation's two sides, a distribution's source and targets. */
function nodeStores(node: WorkflowNode): (string | null)[] {
  const params = node.params as Record<string, unknown>
  if (node.kind.startsWith('trigger.')) return [storeOf(params.store), storeOf(params.account)]
  if (node.kind === 'action.transaction') return [storeOf(params.account), storeOf(params.to)]
  if (node.kind !== 'action.distribute') return []
  const targets = Array.isArray(params.targets) ? (params.targets as { account?: unknown }[]) : []
  return [storeOf(params.from), ...targets.map((target) => storeOf(target.account))]
}

/** Every wallet the live nodes name, each once; the first operation's sides and its fixed amount, signed as it moves. */
export function schemeMoney(live: WorkflowNode[]): SchemeMoney {
  const stores = [...new Set(live.flatMap(nodeStores).filter((id): id is string => Boolean(id)))]
  const operation = live.find((node) => node.kind === 'action.transaction')
  if (!operation) return { stores, from_store: null, to_store: null, amount: null, asset: null }
  const params = operation.params as Record<string, unknown>
  const amount = Number(text(params.amount))
  const from = storeOf(params.account)
  const to = storeOf(params.to)
  // Q130: a sum without an asset is in its account's currency (the one it leaves first), else the base one.
  const code = (
    text(params.asset) ||
    accountCurrency(currencyOf, from, to) ||
    mockAppSettings.base_currency
  ).toLowerCase()
  const fixed = Number.isFinite(amount) && amount > 0
  return {
    stores,
    from_store: from,
    to_store: to,
    amount: fixed ? String(params.tx_kind === 'payment' ? -amount : amount) : null,
    asset: fixed
      ? { symbol: code, name: code.toUpperCase(), coingecko_id: null, chain: null, contract: null, quote: code }
      : null,
  }
}
