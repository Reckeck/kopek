import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'

import { call } from '@/shared/api/ipc'

import { type PurchaseSave, usePurchaseSave } from './use-purchase-save'

const queryClient = new QueryClient()

function viewWith(purchaseIds: string[]): SharedEventView {
  const items = [{ id: 'item-1', purchases: purchaseIds.map((id) => ({ id })) }]
  return { event: { items } } as unknown as SharedEventView
}

function mountSave(open = ref(true)) {
  let state!: ReturnType<typeof usePurchaseSave>
  const onSaved = vi.fn()
  mount(
    defineComponent({
      setup() {
        state = usePurchaseSave(() => viewWith([]), onSaved, open)
        return () => h('div')
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient }]] } },
  )
  return { state, onSaved, open }
}

const save = (overrides: Partial<PurchaseSave> = {}): PurchaseSave => ({
  eventId: 'event-1',
  purchaseId: '',
  draft: { item_id: 'item-1' } as unknown as SharedPurchaseDraft,
  split: {} as unknown as ItemSplit,
  title: 'Taxi',
  ...overrides,
})

const commands = () => vi.mocked(call).mock.calls.map(([command]) => command)

describe('usePurchaseSave', () => {
  let splitFails: boolean
  beforeEach(() => {
    vi.mocked(call).mockReset()
    splitFails = true
    vi.mocked(call).mockImplementation((async (command: string) => {
      if (command === 'add_shared_purchase') return viewWith(['purchase-1'])
      if (command === 'update_shared_purchase') return viewWith(['purchase-1'])
      if (command === 'set_shared_item_split' && splitFails) throw new Error('split failed')
      return viewWith(['purchase-1'])
    }) as typeof call)
  })

  it('refreshes the queries when the second call fails', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { state, onSaved } = mountSave()
    await expect(state.mutateAsync(save())).rejects.toThrow('split failed')
    await flushPromises()
    expect(invalidate).toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('a retry updates the purchase the failed try added instead of adding it again', async () => {
    const { state } = mountSave()
    await expect(state.mutateAsync(save())).rejects.toThrow('split failed')
    splitFails = false
    const saved = await state.mutateAsync(save())
    expect(commands().filter((command) => command === 'add_shared_purchase')).toHaveLength(1)
    expect(commands()).toContain('update_shared_purchase')
    expect(saved.purchaseId).toBe('purchase-1')
  })

  it('after the dialog closes a new save adds again', async () => {
    const { state, open } = mountSave()
    await expect(state.mutateAsync(save())).rejects.toThrow('split failed')
    open.value = false
    await flushPromises()
    splitFails = false
    await state.mutateAsync(save())
    expect(commands().filter((command) => command === 'add_shared_purchase')).toHaveLength(2)
  })
})
