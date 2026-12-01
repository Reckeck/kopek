import { describe, expect, it } from 'vitest'

import { rowTitleKey, splitRows } from './taxes-paid-rows'

const row = (kind: PaidTaxKind, inTotal: boolean): TaxPaidRow => ({
  kind,
  label: '',
  amount: '1',
  operations: 1,
  in_total: inTotal,
})

describe('taxes paid rows', () => {
  it('keeps the lines outside the total apart, in order', () => {
    const { counted, apart } = splitRows([row('vat', true), row('service_charge', false), row('payment', true)])
    expect(counted.map((entry) => entry.kind)).toEqual(['vat', 'payment'])
    expect(apart.map((entry) => entry.kind)).toEqual(['service_charge'])
  })

  it('names a line after its kind', () => {
    expect(rowTitleKey(row('sales_tax', true))).toBe('taxesPaid.kind.sales_tax')
  })
})
