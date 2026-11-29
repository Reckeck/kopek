import { describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import { screenTitle, useScreenTitle } from './page-title'

describe('useScreenTitle', () => {
  it('names the bar while the scope lives and follows the source', async () => {
    const title = ref('BTC')
    const scope = effectScope()
    scope.run(() => useScreenTitle(title))
    expect(screenTitle()).toBe('BTC')
    title.value = 'ETH'
    await nextTick()
    expect(screenTitle()).toBe('ETH')
    scope.stop()
    expect(screenTitle()).toBeNull()
  })

  it('leaves the newer page its title when an older one goes away', () => {
    const older = effectScope()
    const newer = effectScope()
    older.run(() => useScreenTitle('BTC'))
    newer.run(() => useScreenTitle('ETH / USDC'))
    older.stop()
    expect(screenTitle()).toBe('ETH / USDC')
    newer.stop()
    expect(screenTitle()).toBeNull()
  })

  it('an empty title falls back to the route', () => {
    const scope = effectScope()
    scope.run(() => useScreenTitle(null))
    expect(screenTitle()).toBeNull()
    scope.stop()
  })
})
