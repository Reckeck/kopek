import { describe, expect, it } from 'vitest'

import { restoreInput } from './product-restore'

const tea: Product = { id: 'tea', name: 'Чай', archived: false, created_at: '' }

describe('restoreInput', () => {
  it('puts back only what the edit changed', () => {
    expect(restoreInput(tea, { archived: true })).toEqual({ id: 'tea', archived: false })
  })

  it('clears a field that was not set before', () => {
    expect(restoreInput(tea, { name: 'Чай чёрный', unit: 'г', category_id: 'food' })).toEqual({
      id: 'tea',
      name: 'Чай',
      unit: '',
      category_id: '',
    })
  })
})
