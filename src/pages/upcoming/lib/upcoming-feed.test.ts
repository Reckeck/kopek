import { describe, expect, it } from 'vitest'

import { expectedDay, feedDays, flowsOf, inTransit, recentDone, totalsOf, withoutCovered } from './upcoming-feed'

const RUB: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }

function view(id: string, patch: Partial<ExpectedView>): ExpectedView {
  return {
    id,
    kind: 'income',
    from: null,
    to_store_id: 'card',
    asset: RUB,
    amount: '1000',
    earliest: '2026-12-20',
    latest: '2026-12-25',
    state: 'planned',
    reserve: false,
    note: '',
    created_at: '2026-12-01T00:00:00Z',
    overdue: false,
    own_money: false,
    ...patch,
  }
}

function item(id: string, date: string, amount: string | null): UpcomingItem {
  return {
    kind: 'automation',
    source_id: id,
    at: `${date}T09:00:00Z`,
    date,
    title: id,
    store_id: null,
    amount,
    asset: amount === null ? null : RUB,
    shortfall: null,
    estimated: false,
  }
}

const TODAY = '2026-12-19'

describe('feedDays', () => {
  it('interleaves the planned items and the planned expected ones by day, items first', () => {
    const days = feedDays(
      [item('rent', '2026-12-20', '-30000'), item('salary', '2026-12-25', '90000')],
      [
        view('sale', { earliest: '2026-12-20' }),
        view('moving', { state: 'in_transit' }),
        view('done', { state: 'arrived' }),
      ],
      TODAY,
    )
    expect(days.map((day) => day.date)).toEqual(['2026-12-20', '2026-12-25'])
    expect(days[0].entries.map((entry) => entry.kind)).toEqual(['item', 'expected'])
  })

  it('puts an overdue expected item on today', () => {
    expect(expectedDay(view('late', { earliest: '2026-12-01' }), TODAY)).toBe(TODAY)
    expect(feedDays([], [view('late', { earliest: '2026-12-01' })], TODAY)[0].date).toBe(TODAY)
  })
})

describe('the blocks around the feed', () => {
  it('«В пути» holds the items in transit, the soonest first', () => {
    const list = [
      view('b', { state: 'in_transit', latest: '2026-12-30' }),
      view('a', { state: 'in_transit', latest: '2026-12-21' }),
    ]
    expect(inTransit(list).map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('«Прошло» holds the done ones only', () => {
    const list = [view('open', {}), view('arrived', { state: 'arrived' }), view('cancelled', { state: 'cancelled' })]
    expect(recentDone(list).map((entry) => entry.id)).toEqual(['arrived', 'cancelled'])
  })
})

describe('totals', () => {
  it('sums what comes and what leaves; an own planned transfer leaves', () => {
    const flows = flowsOf(
      [item('rent', '2026-12-20', '-30000'), item('note', '2026-12-21', null)],
      [
        view('sale', { amount: '18000' }),
        view('send', { kind: 'transfer', own_money: true, amount: '5000' }),
        view('done', { state: 'arrived', amount: '7' }),
      ],
    )
    expect(totalsOf(flows, (flow) => flow.amount)).toEqual({ coming: 18000, leaving: 35000 })
  })

  it('leaves out a flow without a rate', () => {
    const flows = [
      { amount: 100, currency: 'RUB' },
      { amount: -5, currency: 'XYZ' },
    ]
    expect(totalsOf(flows, (flow) => (flow.currency === 'RUB' ? flow.amount : null))).toEqual({
      coming: 100,
      leaving: 0,
    })
  })
})

describe('withoutCovered', () => {
  const reminder = (id: string, source: ReminderSource | null): Reminder => ({
    id,
    text: id,
    due_at: '2026-12-20T09:00:00Z',
    done: false,
    repeat: null,
    source,
    muted: false,
    user_edited: false,
    snoozed_until: null,
    source_key: '',
    pay: null,
  })
  const remind = (id: string): UpcomingItem => ({ ...item(id, '2026-12-20', null), kind: 'reminder' })

  it('drops the reminders of a shown bill card and keeps the rest', () => {
    const reminders = [
      reminder('bill', { kind: 'utilities', id: 'home' }),
      reminder('other', { kind: 'utilities', id: 'dacha' }),
    ]
    const items = [remind('bill'), remind('other'), item('bill', '2026-12-20', '-100')]
    const kept = withoutCovered(items, reminders, [{ kind: 'utilities', id: 'home' }])
    expect(kept.map((each) => `${each.kind}:${each.source_id}`)).toEqual(['reminder:other', 'automation:bill'])
  })

  it('keeps everything when nothing is covered', () => {
    expect(withoutCovered([remind('bill')], [reminder('bill', { kind: 'rent', id: 'lease' })], [])).toHaveLength(1)
  })
})
