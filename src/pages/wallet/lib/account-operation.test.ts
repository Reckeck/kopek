import { beforeEach, describe, expect, it } from 'vitest'

import { quickAddOpen, quickAddRequest } from '@/shared/lib/quick-add'

import { openAccountOperation } from './account-operation'

describe('openAccountOperation', () => {
  beforeEach(() => {
    quickAddOpen.value = false
    quickAddRequest.value = null
  })

  it('opens Quick add without forcing a kind or a wallet', () => {
    openAccountOperation()
    expect(quickAddOpen.value).toBe(true)
    expect(quickAddRequest.value).toEqual({})
  })
})
