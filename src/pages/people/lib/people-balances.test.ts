import { describe, expect, it } from 'vitest'

import { debtParts, debtRows, debtSide, debtTotals, debtTone } from './people-balances'

const contact = (id: string, name: string, archived = false): Contact => ({
  id,
  name,
  kind: 'person',
  accounts: [],
  note: '',
  archived,
  created_at: '',
  group: '',
})
const summary = (id: string, receivable: string, payable: string): ContactSummary => ({
  contact_id: id,
  tx_count: 0,
  last_tx_at: null,
  last_amount: null,
  last_asset: null,
  receivable_base: receivable,
  payable_base: payable,
  missing_rate: false,
})
const event = (amount: string, currency = 'rub', status: SharedEventStatus = 'in_progress'): ContactEventBalance => ({
  event_id: 'e',
  title: 'кафе',
  starts_on: null,
  ends_on: null,
  currency,
  status,
  amount,
  due_at: null,
})

describe('people balances', () => {
  it('lists who owes me first, then whom I owe, then the settled, leaving out the debt-free and archived', () => {
    const contacts = [
      contact('a', 'Аня'),
      contact('l', 'Лена'),
      contact('o', 'Олег'),
      contact('m', 'Мама'),
      contact('x', 'Старый', true),
    ]
    const summaries = [
      summary('a', '5', '5'),
      summary('l', '0', '15000'),
      summary('o', '5620', '0'),
      summary('m', '0', '0'),
      summary('x', '9', '0'),
    ]
    const terms: DebtTerms[] = [
      { id: 't', contact_id: 'l', asset: 'RUB', due_at: '2026-12-01', note: '', created_at: '' },
    ]
    const rows = debtRows(contacts, summaries, terms)
    expect(rows.map((row) => row.name)).toEqual(['Олег', 'Лена', 'Аня'])
    expect(rows[1]).toMatchObject({ net: -15000, due: '2026-12-01' })
    expect(rows[2]?.net).toBe(0)
  })

  it('adds the totals both ways', () => {
    expect(debtTotals([summary('a', '100', '0'), summary('b', '20', '50')])).toEqual({ owedToMe: 120, iOwe: 50 })
  })

  it('names the side and its colour', () => {
    expect([debtSide(1), debtSide(-1), debtSide(0)]).toEqual(['owesMe', 'iOwe', 'settled'])
    expect([debtTone(1), debtTone(-1), debtTone(0)]).toEqual(['positive', 'negative', 'ink'])
  })

  it('splits a debt into the loan and the open events of its side', () => {
    expect(debtParts(5620, [event('620')], 'rub').map((part) => [part.kind, part.amount])).toEqual([
      ['loan', 5000],
      ['event', 620],
    ])
  })

  it('does not split with one part, a closed event or an event in another currency', () => {
    expect(debtParts(620, [event('620')], 'rub')).toEqual([])
    expect(debtParts(5620, [event('620', 'rub', 'closed')], 'rub')).toEqual([])
    expect(debtParts(5620, [event('620', 'usd')], 'rub')).toEqual([])
  })
})
