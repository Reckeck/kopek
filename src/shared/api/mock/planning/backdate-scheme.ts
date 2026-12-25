/**
 * A rule of «Новое правило» in «Задним числом» (Q114): a scheme started by a monthly `trigger.schedule` that books one
 * operation (`action.transaction`) is backdated like a repeat (core `usecases::workflow::backdate` takes any workflow
 * on a schedule). The mock reads it as the repeat it amounts to; the questions and answers are the repeat's.
 */

import { mockStores } from '../demo'
import { mockAppSettings } from '../vault-data'
import { workflows } from '../workflows/state'
import { storeOf } from './card-money'

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')

/** The money's currency (core executor): the node's asset, else the sub-account's binding or the wallet's own, else the base one. */
function currencyOf(params: Record<string, unknown>, storeId: string): string {
  const asset = params.asset
  const named = typeof asset === 'object' && asset && 'symbol' in asset ? text(asset.symbol) : text(asset)
  const store = mockStores.find((entry) => entry.id === storeId)
  const bound = store && typeof store.binding === 'object' && 'asset' in store.binding ? store.binding.asset.symbol : ''
  return (named || bound || store?.currency || mockAppSettings.base_currency).toUpperCase()
}

/** The operation the rule's `action.transaction` books, as a repeat's template; `null` for any other kind. */
function templateOf(params: Record<string, unknown>): TransactionDraft | null {
  const storeId = storeOf(params.account)
  const kind = text(params.tx_kind)
  if (!storeId || (kind !== 'payment' && kind !== 'topup')) return null
  const symbol = currencyOf(params, storeId)
  const category = text(params.category)
  const body = {
    meta: {
      id: '',
      timestamp: '',
      comment: '',
      categories: category ? [category] : [],
      flow_id: null,
      contact_id: null,
      origin: 'manual' as TxOrigin,
    },
    store_id: storeId,
    asset: { symbol, name: symbol, coingecko_id: null, chain: 'fiat' as Chain, contract: null, quote: symbol },
    amount: text(params.amount) || '0',
    fee: null,
    details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } as KindDetails,
    price: { price_usd: null, price_base: null, price_base_currency: null, fx_override: null },
  }
  return kind === 'payment' ? { payment: { ...body, to: null } } : { topup: { ...body, from: null } }
}

/** The repeat a scheme on a monthly schedule amounts to; `null` when it is not one. */
export function schemeAsRepeat(id: string): Automation | null {
  const workflow = workflows.find((entry) => entry.id === id && !entry.automation)
  if (!workflow) return null
  const graph = JSON.parse(workflow.graph) as WorkflowGraph
  const live = graph.nodes.filter((node) => !node.disabled)
  const trigger = live.find((node) => node.kind === 'trigger.schedule')
  const action = live.find((node) => node.kind === 'action.transaction')
  const params = (trigger?.params ?? {}) as Record<string, unknown>
  if (!trigger || !action || params.every !== 'month') return null
  const template = templateOf(action.params as Record<string, unknown>)
  if (!template) return null
  return {
    id: workflow.id,
    name: workflow.name,
    active: workflow.active,
    preset: null,
    schedule: { monthly: { day: Number(params.day) || 1 } },
    starts_at: workflow.created_at,
    template,
    last_planned_at: null,
    created_at: workflow.created_at,
    amount_mode: 'fixed',
    workday_shift: 'none',
    estimate: null,
    property_id: null,
    time: text(params.time) || '09:00',
    asks: live.some((node) => node.kind === 'action.confirm'),
    optional: false,
  }
}
