import { describe, expect, it } from 'vitest'

import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { switchOn, withSwitch } from './filter-switches'

describe('filter switches', () => {
  it('reads «without a category» as the empty category', () => {
    const on = withSwitch(emptyTxFilter(), 'no_category', true)
    expect(on.category).toBe('')
    expect(switchOn(on, 'no_category')).toBe(true)
    expect(withSwitch(on, 'no_category', false).category).toBeNull()
  })

  it('keeps a chosen category when «without a category» goes off', () => {
    expect(withSwitch(emptyTxFilter({ category: 'cafe' }), 'no_category', false).category).toBe('cafe')
  })

  it('keeps «made automatically» and «by hand» apart', () => {
    const auto = withSwitch(emptyTxFilter(), 'auto_only', true)
    const manual = withSwitch(auto, 'manual_only', true)
    expect([switchOn(manual, 'manual_only'), switchOn(manual, 'auto_only')]).toEqual([true, false])
    expect(switchOn(withSwitch(manual, 'auto_only', true), 'manual_only')).toBe(false)
  })

  it('sets a plain flag', () => {
    expect(switchOn(withSwitch(emptyTxFilter(), 'with_fee', true), 'with_fee')).toBe(true)
  })
})
