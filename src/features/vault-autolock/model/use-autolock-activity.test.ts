import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { call } from '@/shared/api/ipc'
import { useVaultStore } from '@/shared/store/vault'

import { useAutolockActivity } from './use-autolock-activity'

const Host = defineComponent({
  setup() {
    useAutolockActivity()
    return () => null
  },
})

describe('useAutolockActivity', () => {
  afterEach(() => {
    vi.mocked(call).mockReset()
  })

  // T72 removed the only caller of `autolock_activity`: the idle lock then counted from the moment it was set.
  it('reports activity of an unlocked vault, once per interval, and stops with the scope', () => {
    setActivePinia(createPinia())
    useVaultStore().locked = false
    vi.mocked(call).mockResolvedValue(null)
    const wrapper = mount(Host)

    window.dispatchEvent(new Event('pointerdown'))
    window.dispatchEvent(new Event('keydown'))
    expect(vi.mocked(call).mock.calls.filter(([cmd]) => cmd === 'autolock_activity')).toHaveLength(1)

    wrapper.unmount()
    vi.mocked(call).mockClear()
    vi.setSystemTime(Date.now() + 60_000)
    window.dispatchEvent(new Event('pointerdown'))
    expect(call).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('says nothing while the vault is locked', () => {
    setActivePinia(createPinia())
    useVaultStore().locked = true
    const wrapper = mount(Host)
    window.dispatchEvent(new Event('pointerdown'))
    expect(call).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
