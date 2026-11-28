import { describe, expect, it } from 'vitest'

import { chainChoices, chainKinds, chainNearDays } from './chain-pick'

const asset = (symbol: string) => ({ symbol }) as AssetRef
const meta = (id: string, timestamp: string, comment = '') => ({
  id,
  timestamp,
  comment,
  contact_id: null,
  flow_id: 'f',
})
const link = (tx: unknown) => ({ tx, loss: { fee: '0', total: '0' } }) as unknown as FlowLink

const transfer = (id: string, at: string, amount: string, comment = '') =>
  link({
    transfer: {
      meta: meta(id, at, comment),
      from: { store: 'card' },
      to: { store: 'cash' },
      asset: asset('RUB'),
      amount,
      fee: null,
    },
  })
const payment = (id: string, at: string, amount: string, comment = '') =>
  link({ payment: { meta: meta(id, at, comment), store_id: 'card', asset: asset('RUB'), amount, fee: null, to: null } })
const convert = (id: string, at: string) =>
  link({
    convert: {
      meta: meta(id, at),
      from: { account: { store: 'card' }, asset: asset('RUB'), amount: '10000' },
      to: { account: { store: 'bybit' }, asset: asset('USDT'), amount: '98' },
      fee: null,
    },
  })

const stampOf = (entry: FlowLink) => (Object.values(entry.tx)[0] as { meta: { timestamp: string } }).meta.timestamp
const flow = (id: string, links: FlowLink[]) =>
  ({
    flow_id: id,
    currency: 'RUB',
    links,
    started_at: stampOf(links[0]),
    ended_at: stampOf(links[links.length - 1]),
    gave: [],
    got: [],
    gave_value: '0',
    got_value: '0',
    loss: '0',
    difference: '0',
  }) as unknown as FlowSummary

const NOUNS: Record<string, string> = { transfer: 'Перевод', convert: 'Обмен', payment: 'Оплата' }
const words = {
  title: (view: { kind: string; steps: number }) =>
    view.kind === 'exchange' ? 'Обмен ₽ → USDT' : `Связанные · ${view.steps}`,
  kindNoun: (kind: TxKind) => NOUNS[kind] ?? kind,
  count: (count: number) => `${count} оп.`,
  day: (stamp: string) => stamp.slice(0, 10),
}

const older = flow('cash', [
  transfer('t1', '2026-11-10T10:00:00Z', '10000', 'наличные'),
  payment('p1', '2026-11-10T12:00:00Z', '-2500'),
])
const newer = flow('swap', [
  transfer('t2', '2026-11-12T09:00:00Z', '10000'),
  convert('c1', '2026-11-12T10:00:00Z'),
  convert('c2', '2026-11-12T11:00:00Z'),
])

describe('chainKinds', () => {
  it('names each run of one kind once', () => {
    expect(chainKinds(newer, words.kindNoun)).toBe('Перевод → Обмен')
  })

  it('ends a long run of kinds with an ellipsis', () => {
    const long = flow('long', [
      transfer('a', '2026-11-01T00:00:00Z', '1'),
      convert('b', '2026-11-01T01:00:00Z'),
      payment('c', '2026-11-01T02:00:00Z', '-1'),
      transfer('d', '2026-11-01T03:00:00Z', '1'),
    ])
    expect(chainKinds(long, words.kindNoun)).toBe('Перевод → Обмен → Оплата → …')
  })
})

describe('chainChoices', () => {
  it('lists the newest chain first, with its steps, count and day', () => {
    const choices = chainChoices([older, newer], words)
    expect(choices.map((choice) => choice.flowId)).toEqual(['swap', 'cash'])
    expect(choices[0]).toMatchObject({ title: 'Обмен ₽ → USDT', line: 'Перевод → Обмен · 3 оп. · 2026-11-12' })
  })

  it('leaves out the chain the operation is already in', () => {
    expect(chainChoices([older, newer], words, { except: 'swap' }).map((choice) => choice.flowId)).toEqual(['cash'])
  })

  it('finds a chain by its name, a comment, a sum written with spaces, or the date', () => {
    const find = (search: string) => chainChoices([older, newer], words, { search }).map((choice) => choice.flowId)
    expect(find('обмен usdt')).toEqual(['swap'])
    expect(find('НАЛИЧНЫЕ')).toEqual(['cash'])
    expect(find('2 500')).toEqual(['cash'])
    expect(find('2026-11-12')).toEqual(['swap'])
    expect(find('nothing like it')).toEqual([])
  })
})

describe('chainNearDays', () => {
  it('spans a week before the first link and after the last one', () => {
    expect(chainNearDays(newer)).toEqual({ from: '2026-11-05', to: '2026-11-19' })
  })
})
