import { flushPromises, mount } from '@vue/test-utils'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'

import BiometricConfirm from './BiometricConfirm.vue'

const answer = (biometric: string) =>
  vi.mocked(call).mockImplementation(async (name: string) => {
    if (name === 'security_state') return { biometric }
    if (name === 'biometric_confirm') return { token: 'tok', expires_in_secs: 60 }
    return null
  })

async function drawn() {
  const wrapper = mount(BiometricConfirm, {
    props: { purpose: 'vault_transfer' },
    global: { plugins: [VueQueryPlugin] },
  })
  await flushPromises()
  return wrapper
}

describe('BiometricConfirm', () => {
  beforeEach(() => vi.mocked(call).mockReset())

  it('draws nothing unless quick entry is usable now', async () => {
    for (const state of ['unavailable', 'available', 'password_required']) {
      answer(state)
      expect((await drawn()).find('button').exists()).toBe(false)
    }
  })

  it('a tap asks for the confirmation of its purpose and hands the token on', async () => {
    answer('enabled')
    const wrapper = await drawn()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(vi.mocked(call)).toHaveBeenCalledWith('biometric_confirm', { purpose: 'vault_transfer' })
    expect(wrapper.emitted('confirmed')).toEqual([['tok']])
  })

  it('a refusal says why in a short line and sends nothing', async () => {
    answer('enabled')
    const wrapper = await drawn()
    vi.mocked(call).mockImplementation(async (name: string) => {
      if (name === 'biometric_confirm') throw 'BIOMETRIC_PASSWORD_REQUIRED: biometric unlock: PasswordRequired'
      return { biometric: 'password_required' }
    })
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('confirmed')).toBeUndefined()
    expect(wrapper.find('[data-biometric-confirm-reason]').exists()).toBe(true)
  })
})
