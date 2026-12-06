import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'

import { claimTxCard, txCardInline, useTxCardHost } from './tx-details'

describe('tx card host registry', () => {
  it('falls back to the sheet when nobody claims the card', () => {
    expect(txCardInline.value).toBe(false)
  })

  it('counts claims and releases each only once', () => {
    const first = claimTxCard()
    const second = claimTxCard()
    expect(txCardInline.value).toBe(true)
    first()
    first()
    expect(txCardInline.value).toBe(true)
    second()
    expect(txCardInline.value).toBe(false)
  })

  it('follows the page: claimed while active, released when it turns off or the scope ends', async () => {
    const active = ref(false)
    const scope = effectScope()
    scope.run(() => useTxCardHost(active))
    expect(txCardInline.value).toBe(false)
    active.value = true
    await nextTick()
    expect(txCardInline.value).toBe(true)
    active.value = false
    await nextTick()
    expect(txCardInline.value).toBe(false)
    active.value = true
    await nextTick()
    scope.stop()
    expect(txCardInline.value).toBe(false)
  })
})
