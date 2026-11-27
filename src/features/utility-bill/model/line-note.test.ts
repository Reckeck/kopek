import { describe, expect, it } from 'vitest'

import type { SumPart } from '@/shared/lib/money-parts'

import { automated, lineNote, payable } from './line-note'

const t = (key: string) => key
const text = (parts: SumPart[]) => parts.map((part) => ('text' in part ? part.text : `[${part.amount}]`)).join('')
const base = {
  id: 'x',
  name: 'X',
  active: true,
  currency: 'rub',
  property_id: 'flat',
  store_id: null,
  category: 'utilities',
}
const line = (kind: UtilityKind, patch: Partial<UtilityBillLine> = {}): UtilityBillLine => ({
  item: { ...base, kind },
  previous_reading: '120',
  reading: '124',
  consumption: '4',
  amount: '184',
  paid: '0',
  includes_deposit: false,
  zones: [],
  estimate: null,
  ...patch,
})
const water: UtilityKind = { metered: { unit: 'м³', tariff: '46', formula: null, zones: [] } }
const rent = (automation: string | null): UtilityKind => ({
  housing: { amount: '35000', deposit: null, due_day: 10, automation_id: automation },
})

describe('bill line note', () => {
  it('shows what a read meter is made of', () => {
    expect(text(lineNote(line(water), t, null))).toBe('4 м³ × [46]')
  })

  it('says a meter waits for its reading, with the estimate', () => {
    const unread = line(water, { reading: null, consumption: null, amount: null, estimate: '1270' })
    expect(text(lineNote(unread, t, null))).toBe('utilitiesScreen.billSheet.unreadAbout')
    expect(payable(unread)).toBe(false)
  })

  it('leaves out rent an automation pays and what is already paid', () => {
    expect(automated(line(rent('a1')))).toBe(true)
    expect(payable(line(rent('a1')))).toBe(false)
    expect(text(lineNote(line(rent('a1')), t, 'Аренда'))).toBe('utilitiesScreen.billSheet.automatedNamed')
    expect(payable(line(water, { paid: '184' }))).toBe(false)
    expect(payable(line(rent(null)))).toBe(true)
  })
})
