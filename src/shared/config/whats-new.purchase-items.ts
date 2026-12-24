/**
 * `What's new`, purchase-items W1: «Что купили» of an expense, price tags in the shop's currency; W2: the product
 * directory — names picked as you type, typical purchases, «Товары» in the budget and a product's page; W3: «Моя
 * инфляция», a product can be deleted, «Как в прошлый раз» beside «Что купили»; W4: «Что купили» in its own window.
 */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PURCHASE_ITEMS: WhatsNewEntry[] = [
  {
    id: 'itemsDiscount',
    date: '2026-12-24',
    points: [
      { key: 'line', route: 'dashboard' },
      { key: 'stats', route: 'money-review' },
    ],
  },
  { id: 'purchaseSum', date: '2026-12-16', points: [{ key: 'amount', route: 'dashboard' }] },
  {
    id: 'personalInflation',
    date: '2026-12-15',
    points: [
      { key: 'report', route: 'money-review' },
      { key: 'window', route: 'dashboard' },
      { key: 'lastList', route: 'dashboard' },
      { key: 'delete' },
    ],
  },
  {
    id: 'products',
    date: '2026-12-13',
    points: [
      { key: 'combobox', route: 'dashboard' },
      { key: 'typical', route: 'dashboard' },
      { key: 'budget', route: 'money' },
      { key: 'page' },
    ],
  },
  {
    id: 'purchaseItems',
    date: '2026-12-12',
    points: [
      { key: 'chip', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
    ],
  },
]
