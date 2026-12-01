import { flushPromises } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createApp, defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'

import { useReceiveVault } from './use-receive-vault'

const waiting = { phase: 'waiting', device_name: 'Banana', code: null } as unknown as TransferReceiveView

function mountHook() {
  let api!: ReturnType<typeof useReceiveVault>
  const app = createApp(
    defineComponent({
      setup() {
        api = useReceiveVault()
        return () => h('div')
      },
    }),
  )
  app.use(VueQueryPlugin, { queryClient: new QueryClient() })
  app.mount(document.createElement('div'))
  return api
}

describe('useReceiveVault', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
  })

  it('starts idle with no view', () => {
    const api = mountHook()
    expect(api.phase.value).toBe('idle')
    expect(api.view.value).toBeNull()
  })

  it('shows the waiting view the backend answers with', async () => {
    vi.mocked(call).mockResolvedValue(waiting)
    const api = mountHook()
    api.start.mutate()
    await flushPromises()
    expect(call).toHaveBeenCalledWith('transfer_receive_start')
    expect(api.view.value).toEqual(waiting)
    expect(api.phase.value).toBe('waiting')
  })

  it('sends the answer to the request', async () => {
    vi.mocked(call).mockResolvedValue(null)
    const api = mountHook()
    api.decide.mutate(true)
    await flushPromises()
    expect(call).toHaveBeenCalledWith('transfer_receive_decide', { accept: true })
  })

  it('stop() ends the window and clears the view', async () => {
    vi.mocked(call).mockResolvedValue(waiting)
    const api = mountHook()
    api.start.mutate()
    await flushPromises()
    api.stop()
    expect(call).toHaveBeenCalledWith('transfer_receive_stop')
    expect(api.view.value).toBeNull()
  })
})
