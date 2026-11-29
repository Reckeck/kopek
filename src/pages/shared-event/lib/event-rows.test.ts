import { describe, expect, it } from 'vitest'

import {
  ME,
  naiveTransfers,
  offPlan,
  planRows,
  purchaseRows,
  settleSide,
  shareRows,
  touchesMe,
  transferRows,
} from './event-rows'

const purchase = (id: string, buyer: string, amount: string): Purchase => ({
  id,
  buyer,
  qty: '1',
  amount,
  currency: 'rub',
  price_mode: 'total',
  rate_to_event: '1',
  rate_manual: false,
  tx_id: null,
  tx_owned: false,
  at: '2026-11-14T12:00:00Z',
})

const item = (
  id: string,
  title: string,
  purchases: Purchase[],
  split: ItemSplit,
  plan: string | null = null,
): EventItem => ({
  id,
  title,
  unit: 'pcs',
  category_id: null,
  plan: plan ? { qty: '1', price: plan, price_mode: 'total' } : null,
  purchases,
  cancelled: false,
  split,
})

const person = (id: string, name: string, share: string, paid: string, saldo: string, moved = '0'): PersonView => ({
  id,
  name,
  kind: id === ME ? 'me' : 'contact',
  contact_id: null,
  has_details: false,
  is_organizer: id === ME,
  share,
  paid,
  moved,
  written_off: '0',
  saldo,
  due_at: null,
})

function view(): SharedEventView {
  const items = [
    item('meat', 'Мясо', [purchase('p1', 'petya', '3000')], { equal: { among: [] } }, '2500'),
    item('drinks', 'Напитки', [purchase('p2', ME, '1200')], { equal: { among: [ME, 'petya'] } }),
    item('veg', 'Овощи', [], { equal: { among: [] } }, '900'),
  ]
  return {
    event: {
      id: 'e1',
      title: 'Шашлыки',
      created_at: '',
      note: '',
      archived: false,
      starts_on: null,
      ends_on: null,
      currency: 'rub',
      rounding_step: '1',
      category_id: null,
      organizer: ME,
      i_participate: true,
      participants: [],
      items,
      settlements: [],
      adjustments: [],
    },
    status: 'in_progress',
    totals: { planned: '3400', spent: '4200', diff: '500' },
    people: [
      person(ME, '', '1600', '1200', '400'),
      person('petya', 'Петя', '1600', '3000', '-1400'),
      person('anya', 'Аня', '1000', '0', '0', '1000'),
    ],
    items: [
      {
        item_id: 'meat',
        cost: '3000',
        qty: '1',
        plan_total: '2500',
        plan_qty: '1',
        diff_money: '500',
        diff_qty: '0',
        bought: true,
        shares: [
          { participant_id: ME, amount: '1000' },
          { participant_id: 'petya', amount: '1000' },
          { participant_id: 'anya', amount: '1000' },
        ],
      },
      {
        item_id: 'drinks',
        cost: '1200',
        qty: '1',
        plan_total: null,
        plan_qty: null,
        diff_money: '0',
        diff_qty: '0',
        bought: true,
        shares: [
          { participant_id: ME, amount: '600' },
          { participant_id: 'petya', amount: '600' },
        ],
      },
      {
        item_id: 'veg',
        cost: '0',
        qty: '0',
        plan_total: '900',
        plan_qty: '1',
        diff_money: '0',
        diff_qty: '0',
        bought: false,
        shares: [],
      },
    ],
    purchases: [],
    settlements: [],
    plan: [{ from: ME, to: 'petya', amount: '400' }],
    mine: null,
    overrides_invalid: false,
  }
}

describe('event rows', () => {
  it('lists the bought items with their buyers and how they are shared', () => {
    expect(purchaseRows(view())).toEqual([
      { id: 'meat', title: 'Мясо', category: null, buyers: ['petya'], split: 'all', among: 3, cost: 3000 },
      { id: 'drinks', title: 'Напитки', category: null, buyers: [ME], split: 'some', among: 2, cost: 1200 },
    ])
  })

  it('says what a payment is for: what the receiver bought and the payer shares', () => {
    expect(transferRows(view())).toEqual([{ from: ME, to: 'petya', amount: 400, items: ['Мясо'] }])
  })

  it('counts the payments it would take without netting', () => {
    // meat: me→petya, anya→petya; drinks: petya→me
    expect(naiveTransfers(view())).toBe(3)
  })

  it('gives everyone what is left between them and the rest, and marks a share paid back', () => {
    const rows = shareRows(view())
    expect(rows.map((row) => [row.id, row.balance, row.paidOff])).toEqual([
      [ME, -400, false],
      ['petya', 1400, false],
      ['anya', 0, true],
    ])
  })

  it('reads the plan against what was bought, and what came outside it', () => {
    expect(planRows(view()).map((row) => [row.id, row.bought, row.cost, row.planned])).toEqual([
      ['meat', true, 3000, 2500],
      ['drinks', true, 1200, null],
      ['veg', false, 0, 900],
    ])
    expect(offPlan(view())).toEqual({ titles: ['Напитки'], amount: 1200 })
  })
})

describe('settle side', () => {
  it('names the participant who is not the organizer and which way the money goes', () => {
    expect(settleSide({ from: 'petya', to: ME }, ME)).toEqual({ participant: 'petya', direction: 'to_organizer' })
    expect(settleSide({ from: ME, to: 'petya' }, ME)).toEqual({ participant: 'petya', direction: 'from_organizer' })
    expect(settleSide({ from: ME, to: 'petya' }, 'petya')).toEqual({ participant: ME, direction: 'to_organizer' })
    expect(touchesMe({ from: 'anya', to: 'petya' })).toBe(false)
  })
})
