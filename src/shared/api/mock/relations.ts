/** `get_entity_card` for `pnpm dev`: a simplified copy of core `relations`. */

import { assetKey } from '@/shared/lib/asset-ref'
import { txContactIds, txId, txLegs, txMeta } from '@/shared/lib/transactions'
import { matchesCategory } from './category-count'
import { mockStores, mockTransactions } from './demo'
import { mockCategories, mockContacts } from './ledger/seed'
import { mockOverview, mockOwnPositions, mockStore } from './tree'
import { alerts, goals } from './planning/state'
import { workflows } from './workflows/state'

const CAP = 20

function group(kind: RelationKind, items: RelationItem[]): RelationGroup[] {
  return items.length ? [{ kind, items: items.slice(0, CAP), total: items.length }] : []
}

function item(kind: EntityKind, id: string, label: string, extra: Partial<RelationItem> = {}): RelationItem {
  return { target: { kind, id }, label, when: null, value: null, currency: null, archived: false, ...extra }
}

function storeItem(id: string): RelationItem[] {
  const store = mockStore(id)
  return store ? [item('store', store.id, store.name, { archived: store.archived })] : []
}

const storeIdsOf = (tx: Transaction) => [...new Set(txLegs(tx).map((leg) => leg.store_id))]

function txItems(txs: Transaction[]): RelationItem[] {
  return [...txs]
    .sort((left, right) => txMeta(right).timestamp.localeCompare(txMeta(left).timestamp))
    .map((tx) => item('tx', txId(tx), txMeta(tx).comment, { when: txMeta(tx).timestamp }))
}

function relations(target: EntityRef): RelationGroup[] {
  const { id } = target
  switch (target.kind) {
    case 'store':
      return [
        ...group('parent', mockStore(id)?.parent_id ? storeItem(mockStore(id)?.parent_id ?? '') : []),
        ...group(
          'children',
          mockStores.filter((store) => store.parent_id === id).flatMap((store) => storeItem(store.id)),
        ),
        ...group('transactions', txItems(mockTransactions.filter((tx) => storeIdsOf(tx).includes(id)))),
      ]
    case 'tx': {
      const tx = mockTransactions.find((entry) => txId(entry) === id)
      if (!tx) return []
      const flow = txMeta(tx).flow_id
      return [
        ...group('stores', storeIdsOf(tx).flatMap(storeItem)),
        ...group(
          'categories',
          txMeta(tx).categories.map((key) =>
            item('category', key, mockCategories.find((cat) => cat.key === key)?.name ?? ''),
          ),
        ),
        ...group(
          'contacts',
          [...new Set(txContactIds(tx))].map((contact) =>
            item('contact', contact, mockContacts.find((entry) => entry.id === contact)?.name ?? ''),
          ),
        ),
        ...group(
          'flow',
          flow ? txItems(mockTransactions.filter((other) => txId(other) !== id && txMeta(other).flow_id === flow)) : [],
        ),
      ]
    }
    case 'category':
      // The counting rule: a category's card lists what carries it or one of its subcategories.
      return group(
        'transactions',
        txItems(mockTransactions.filter((tx) => matchesCategory(txMeta(tx).categories, id, false, mockCategories))),
      )
    case 'contact':
      return group('transactions', txItems(mockTransactions.filter((tx) => txContactIds(tx).includes(id))))
    case 'goal': {
      const stores = goals.find((goal) => goal.id === id)?.scope.store_ids ?? []
      // Like the core: workflows quoting one of the goal's wallets fill it.
      const filling = workflows.filter((flow) => stores.some((store) => flow.graph.includes(`"${store}"`)))
      return [
        ...group('stores', stores.flatMap(storeItem)),
        ...group(
          'workflows',
          filling.map((flow) => item('workflow', flow.id, flow.name, { archived: !flow.active })),
        ),
      ]
    }
    case 'asset':
      // Like core `asset_relations`: the wallets holding it (with how much) and its price alerts.
      return [
        ...group(
          'stores',
          assetHoldings(id).map(({ store, position }) =>
            item('store', store.id, store.name, {
              archived: store.archived,
              value: position.quantity,
              currency: position.asset.symbol,
            }),
          ),
        ),
        ...group(
          'alerts',
          alerts
            .filter((alert) => assetKey(alert.asset) === id)
            .map((alert) => item('alert', alert.id, alert.asset.symbol)),
        ),
      ]
    default:
      return []
  }
}

/** The wallets holding the asset `key`, with their position in it. */
function assetHoldings(key: string) {
  return mockStores.flatMap((store) =>
    mockOwnPositions(store.id)
      .filter((position) => assetKey(position.asset) === key && Number(position.quantity) !== 0)
      .map((position) => ({ store, position })),
  )
}

export function mockEntityCard(target: EntityRef): EntityCard {
  const card: EntityCard = {
    target,
    title: '',
    value: null,
    currency: null,
    archived: false,
    missing: false,
    groups: [],
  }
  const { id } = target
  if (target.kind === 'store') {
    const store = mockStore(id)
    if (!store) return { ...card, missing: true }
    const overview = mockOverview(id, true)
    Object.assign(card, {
      title: store.name,
      archived: store.archived,
      value: overview.subtree_base,
      currency: overview.base_currency,
    })
  } else if (target.kind === 'tx') {
    const tx = mockTransactions.find((entry) => txId(entry) === id)
    if (!tx) return { ...card, missing: true }
    Object.assign(card, { title: txMeta(tx).comment, transaction: tx })
  } else if (target.kind === 'category') {
    const category = mockCategories.find((entry) => entry.key === id)
    if (!category) return { ...card, missing: true }
    Object.assign(card, { title: category.name ?? '', archived: category.archived })
  } else if (target.kind === 'goal') {
    const goal = goals.find((entry) => entry.id === id)
    if (!goal) return { ...card, missing: true }
    Object.assign(card, { title: goal.name, value: goal.target_amount, currency: goal.currency })
  } else if (target.kind === 'asset') {
    const asset = assetHoldings(id)[0]?.position.asset ?? alerts.find((alert) => assetKey(alert.asset) === id)?.asset
    if (!asset) return { ...card, missing: true }
    card.title = asset.symbol
  } else if (target.kind === 'contact') {
    const contact = mockContacts.find((entry) => entry.id === id)
    if (!contact) return { ...card, missing: true }
    Object.assign(card, { title: contact.name, archived: contact.archived })
  }
  return { ...card, groups: relations(target) }
}
