import { describe, expect, it } from 'vitest'

import { accountSubtitle } from './account-subtitle'

describe('accountSubtitle', () => {
  it('shows the kind and the sub-accounts', () => {
    expect(accountSubtitle('Тинькофф', 'Банк', null)).toBe('Банк')
    expect(accountSubtitle('Тинькофф', 'Банк', 'Субсчета: 2')).toBe('Банк · Субсчета: 2')
  })

  it('drops a kind that repeats the name', () => {
    expect(accountSubtitle('Наличные', 'Наличные', null)).toBe('')
    expect(accountSubtitle('наличные ', 'Наличные', 'Субсчета: 1')).toBe('Субсчета: 1')
  })
})
