import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions } from '../demo'
import { mockTaxExports, taxExportCommands } from './export'

const run = <T>(name: string, args?: Record<string, unknown>) =>
  Promise.resolve().then(() => taxExportCommands[name]({ cmd: name, args } as never) as Promise<T>)

describe('mock tax exports', () => {
  it('lists КУДиР rows of sorted business income and marks the history changed after an edit', async () => {
    const store = { ...mockStores[0], id: 'mock-business', business: true }
    mockStores.push(store)
    const income = (id: string, amount: string, kind?: IncomeKind) =>
      ({
        topup: {
          meta: {
            id,
            timestamp: '2030-03-01T10:00:00Z',
            comment: '',
            categories: [],
            flow_id: null,
            contact_id: null,
            origin: 'manual',
            ...(kind ? { tax: { income_kind: kind } } : {}),
          },
          store_id: store.id,
          asset: { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' },
          amount,
        },
      }) as unknown as Transaction
    mockTransactions.push(income('i1', '80000', 'activity'), income('i2', '15000'))
    const data = await run<TaxExportData>('get_tax_export', { kind: 'kudir', year: 2030 })
    expect(data.kudir.map((row) => row.income)).toEqual(['80000'])
    expect(data.warnings.unsorted).toBe(1)
    await run('record_tax_export', { kind: 'kudir', year: 2030 })
    expect((await run<TaxExportView[]>('list_tax_exports'))[0].changed).toBe(false)
    mockTransactions.push(income('i3', '60000', 'activity'))
    expect((await run<TaxExportView[]>('list_tax_exports'))[0].changed).toBe(true)
    mockTaxExports.length = 0
  })
})
