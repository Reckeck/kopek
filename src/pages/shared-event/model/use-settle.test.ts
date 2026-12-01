import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { call } from '@/shared/api/ipc'

import { type CloseChange, useCloseEvent } from './use-settle'

const queryClient = new QueryClient()

function mountClose() {
  let state!: ReturnType<typeof useCloseEvent>
  const onDone = vi.fn()
  mount(
    defineComponent({
      setup() {
        state = useCloseEvent(onDone)
        return () => h('div')
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient }]] } },
  )
  return { state, onDone }
}

const change: CloseChange = {
  eventId: 'event-1',
  title: 'Trip',
  remainder: [{ participant: 'anna', kind: 'write_off' }],
  due: [{ participant: 'anna', at: '2026-12-31' }],
}

describe('useCloseEvent', () => {
  let dueFails: boolean
  beforeEach(() => {
    vi.mocked(call).mockReset()
    dueFails = true
    vi.mocked(call).mockImplementation((async (command: string) => {
      if (command === 'set_shared_due' && dueFails) throw new Error('due failed')
      return undefined
    }) as typeof call)
  })

  it('refreshes the queries when a later call fails', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { state, onDone } = mountClose()
    await expect(state.mutateAsync(change)).rejects.toThrow('due failed')
    await flushPromises()
    expect(invalidate).toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('a retry does not write the same remainder off twice', async () => {
    const { state, onDone } = mountClose()
    await expect(state.mutateAsync(change)).rejects.toThrow('due failed')
    dueFails = false
    await state.mutateAsync(change)
    const commands = vi.mocked(call).mock.calls.map(([command]) => command)
    expect(commands.filter((command) => command === 'write_off_shared')).toHaveLength(1)
    expect(commands).toContain('archive_shared_event')
    expect(onDone).toHaveBeenCalled()
  })
})
