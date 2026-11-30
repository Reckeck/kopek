import { describe, expect, it } from 'vitest'

import { firstPartAmount, partErrors, partsInput, partsValid, storedParts } from './exchange-parts'
import { emptyQuickForm, quickErrors, quickFormToInput } from './quick-form'

const form = { storeId: 'card', toStoreId: 'krugthai', toAmount: '26000' }

describe('Q125: exchange parts', () => {
  it('the first wallet keeps what the rows leave of the total', () => {
    expect(firstPartAmount('26000', [{ storeId: 'cash', amount: '6000' }])).toBe('20000')
    expect(firstPartAmount('26000', [{ storeId: 'cash', amount: '' }])).toBe('26000')
  })

  it('each row needs a wallet of its own and a positive sum', () => {
    const errors = partErrors(form, [
      { storeId: '', amount: '6000' },
      { storeId: 'krugthai', amount: '0' },
    ])
    expect(errors.rows[0].storeId).toBeTruthy()
    expect(errors.rows[1].storeId).toBeTruthy()
    expect(errors.rows[1].amount).toBeTruthy()
    expect(partsValid(errors)).toBe(false)
  })

  it('rows that leave nothing for the first wallet are refused', () => {
    const errors = partErrors(form, [{ storeId: 'cash', amount: '26000' }])
    expect(errors.rest).toBeTruthy()
    expect(partsValid(partErrors(form, [{ storeId: 'cash', amount: '6000' }]))).toBe(true)
  })

  it('no rows: the backend gets no parts, the form no error', () => {
    expect(partsInput('krugthai', '26000', [])).toEqual([])
    expect(partsValid(partErrors(form, []))).toBe(true)
  })

  it('the input names the first wallet with the rest, then each row', () => {
    expect(partsInput('krugthai', '26000', [{ storeId: 'cash', amount: '6000' }])).toEqual([
      { store_id: 'krugthai', amount: '20000' },
      { store_id: 'cash', amount: '6000' },
    ])
  })

  it('a stored exchange gives back its rows without the first wallet', () => {
    const record = {
      to_parts: [
        { store_id: 'krugthai', amount: '20000' },
        { store_id: 'cash', amount: '6000' },
      ],
    } as unknown as ConvertTx
    expect(storedParts(record)).toEqual([{ storeId: 'cash', amount: '6000' }])
  })

  it('the quick form sends the total and the parts', () => {
    const state = {
      ...emptyQuickForm('convert', 'card'),
      toStoreId: 'krugthai',
      amount: '78000',
      toAmount: '26000',
      toParts: [{ storeId: 'cash', amount: '6000' }],
    }
    expect(quickErrors(state).toParts).toBeNull()
    const asset = {
      symbol: 'RUB',
      name: 'RUB',
      coingecko_id: null,
      chain: 'fiat',
      contract: null,
    } as unknown as AssetRef
    const input = quickFormToInput(state, asset, { ...asset, symbol: 'THB' })
    expect(input.type === 'convert' && input.to.amount).toBe('26000')
    expect(input.type === 'convert' && input.to_parts).toEqual([
      { store_id: 'krugthai', amount: '20000' },
      { store_id: 'cash', amount: '6000' },
    ])
    expect(quickErrors({ ...state, toParts: [{ storeId: 'cash', amount: '' }] }).toParts).toBeTruthy()
  })
})
