import { describe, expect, it } from 'vitest'

import { emptyQuickForm } from '@/features/transaction-create'

import { emptyQuickMore } from './quick-more'
import { type QuickContext, heldFieldsOf, hiddenMoreFields, quickFieldsShown } from './quick-levels'

const SIMPLE = { known: true, advanced: false }
const ADVANCED = { known: true, advanced: true }
const UNKNOWN = { known: false, advanced: false }

describe('quickFieldsShown', () => {
  const form = emptyQuickForm()
  const more = emptyQuickMore()
  const none = heldFieldsOf(form, more)
  const bare: QuickContext = { cashbackRule: false, periodRule: false, propertyModule: false, propertyLinked: false }

  it('draws every advanced field at the advanced level', () => {
    expect(
      Object.values(quickFieldsShown(ADVANCED, none, form, { ...bare, propertyModule: true })).every(Boolean),
    ).toBe(true)
  })

  it('draws none of them for a new operation at the simple level', () => {
    expect(Object.values(quickFieldsShown(SIMPLE, none, form, bare)).some(Boolean)).toBe(false)
  })

  it('draws nothing before the settings arrive', () => {
    expect(Object.values(quickFieldsShown(UNKNOWN, none, form, bare)).some(Boolean)).toBe(false)
  })

  it('keeps a field an edited operation holds, and only that one', () => {
    const shown = quickFieldsShown(SIMPLE, heldFieldsOf(form, { ...more, fee: '1.5' }), form, bare)
    expect(shown.fee).toBe(true)
    expect(shown.receipt).toBe(false)
    expect(hiddenMoreFields(shown)).toEqual(['receipt', 'taxes', 'withheld', 'event', 'property'])
  })

  it('keeps a held period and a held receipt of an edit', () => {
    const period = { ...form, period: { kind: 'range', start: '2026-12-01', end: '2026-12-31' } as const }
    const held = heldFieldsOf(period, { ...more, receiptAmount: '9' })
    expect(quickFieldsShown(SIMPLE, held, period, bare)).toMatchObject({ period: true, receipt: true })
  })

  it('holds nothing for an empty edit, and a held field shows at the advanced level too', () => {
    expect(heldFieldsOf(form, more)).toMatchObject({ fee: false, period: false, parts: false })
    expect(quickFieldsShown(ADVANCED, { fee: true }, form, bare).fee).toBe(true)
  })

  it('keeps the expected state the form carries', () => {
    const expected = { ...form, expected: { state: 'planned' } as unknown as NonNullable<typeof form.expected> }
    expect(quickFieldsShown(SIMPLE, none, expected, bare).expected).toBe(true)
  })

  it('keeps the cashback chip for an account with a cashback rule, and the period chip for a category with a rule', () => {
    expect(quickFieldsShown(SIMPLE, none, form, { ...bare, cashbackRule: true }).cashback).toBe(true)
    expect(quickFieldsShown(SIMPLE, none, form, { ...bare, periodRule: true }).period).toBe(true)
    expect(quickFieldsShown(SIMPLE, none, form, bare)).toMatchObject({ cashback: false, period: false })
  })

  it('gates the property object by the module, not by the level', () => {
    expect(quickFieldsShown(ADVANCED, none, form, bare).property).toBe(false)
    expect(quickFieldsShown(SIMPLE, none, form, { ...bare, propertyModule: true }).property).toBe(true)
    expect(quickFieldsShown(SIMPLE, none, form, { ...bare, propertyLinked: true }).property).toBe(true)
    expect(hiddenMoreFields(quickFieldsShown(SIMPLE, none, form, bare))).toContain('property')
  })
})
