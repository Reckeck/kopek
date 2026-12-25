import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'

import { claimTxCard, openTxDetails, txCardInline, txDetailsList, txNeighbours, useTxCardHost } from './tx-details'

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

describe('txNeighbours', () => {
  const row = (id: string) => ({ payment: { meta: { id } } }) as unknown as Transaction
  const list = [row('first'), row('second'), row('third')]

  it('names the place and both neighbours of a row inside the list', () => {
    expect(txNeighbours(list, 'second')).toEqual({ place: 2, total: 3, previous: list[0], next: list[2] })
  })

  it('has no step past an end', () => {
    expect(txNeighbours(list, 'first')?.previous).toBeNull()
    expect(txNeighbours(list, 'third')?.next).toBeNull()
  })

  it('is nothing for an operation outside the list, alone in it, or with no card', () => {
    expect(txNeighbours(list, 'elsewhere')).toBeNull()
    expect(txNeighbours([list[0]], 'first')).toBeNull()
    expect(txNeighbours(list, null)).toBeNull()
  })
})

describe('txDetailsList', () => {
  const row = (id: string) => ({ payment: { meta: { id } } }) as unknown as Transaction

  it('keeps a given array as it was', () => {
    const list = [row('a'), row('b')]
    openTxDetails(list[0], list)
    expect(txDetailsList.value).toEqual(list)
  })

  it('follows a getter: rows the list gains later join the card’s list', () => {
    const loaded = ref([row('a'), row('b')])
    openTxDetails(loaded.value[0], () => loaded.value)
    expect(txNeighbours(txDetailsList.value, 'b')?.next).toBeNull()
    loaded.value = [...loaded.value, row('c')]
    expect(txNeighbours(txDetailsList.value, 'b')?.next).toBe(loaded.value[2])
  })

  it('drops a followed list when a card opens without one outside it', () => {
    const loaded = ref([row('a'), row('b')])
    openTxDetails(loaded.value[0], () => loaded.value)
    openTxDetails(row('z'))
    expect(txDetailsList.value).toEqual([])
  })
})
