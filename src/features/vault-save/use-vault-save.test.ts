import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { call } from '@/shared/api/ipc'
import { useVaultStore } from '@/shared/store'
import { createPinia, setActivePinia } from 'pinia'

import { useVaultSave } from './use-vault-save'

vi.mock('@/shared/api/use-backend-event', () => ({ useBackendEvent: vi.fn() }))

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

function mountSaver() {
  return mount(
    defineComponent({
      setup() {
        useVaultSave()
        return () => null
      },
    }),
  )
}

describe('useVaultSave', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(call).mockReset()
    vi.mocked(call).mockResolvedValue(undefined)
  })

  it('writes the batch when the window goes to the background', async () => {
    useVaultStore().locked = false
    const wrapper = mountSaver()
    setVisibility('hidden')
    await flushPromises()
    expect(call).toHaveBeenCalledWith('flush_vault')
    wrapper.unmount()
  })

  it('does nothing when the window comes back or the vault is locked', async () => {
    const wrapper = mountSaver()
    useVaultStore().locked = true
    setVisibility('hidden')
    useVaultStore().locked = false
    setVisibility('visible')
    await flushPromises()
    expect(call).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
