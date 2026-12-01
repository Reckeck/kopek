import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { useVaultStore } from '@/shared/store/vault'

import VaultUnlockDialog from './VaultUnlockDialog.vue'

const replace = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace }) }))

const mounted: ReturnType<typeof mount>[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  vi.mocked(call).mockImplementation(async (cmd: string) => {
    throw new Error(`unmocked ipc call: ${cmd}`)
  })
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('VaultUnlockDialog', () => {
  it('shows the given path when it mounts already open (a received vault)', async () => {
    useVaultStore()
    const wrapper = mount(VaultUnlockDialog, {
      attachTo: document.body,
      props: { open: true, path: '/tmp/mock/received.wallet' },
    })
    mounted.push(wrapper)
    await flushPromises()
    expect(document.body.textContent).toContain('/tmp/mock/received.wallet')
    expect(document.body.querySelector('#unlock-path')).toBeNull()
  })

  it('starts over for another path when it is reopened', async () => {
    useVaultStore()
    const wrapper = mount(VaultUnlockDialog, { attachTo: document.body, props: { open: false, path: '/a.wallet' } })
    mounted.push(wrapper)
    await wrapper.setProps({ path: '/b.wallet', open: true })
    await flushPromises()
    expect(document.body.textContent).toContain('/b.wallet')
  })

  it('asks no password for a picked file without one, and asks for an encrypted one', async () => {
    vi.mocked(call).mockImplementation(async (cmd: string) => {
      if (cmd === 'pick_vault_file')
        return { path: '/p/plain.wallet', display_name: 'plain.wallet', imported: false, encrypted: false }
      if (cmd === 'vault_file_encrypted') return false
      throw new Error(`unmocked ipc call: ${cmd}`)
    })
    useVaultStore()
    const wrapper = mount(VaultUnlockDialog, { attachTo: document.body, props: { open: true, path: null } })
    mounted.push(wrapper)
    await flushPromises()
    expect(document.body.querySelector('#unlock-password')).not.toBeNull()
    ;(document.body.querySelector('#unlock-path ~ button, button[aria-label]') as HTMLElement).click()
    await flushPromises()
    expect(document.body.querySelector('#unlock-password')).toBeNull()
  })

  it('asks the backend about a typed path and hides the password for a plain file', async () => {
    const asked: unknown[] = []
    vi.mocked(call).mockImplementation(async (cmd: string, args?: unknown) => {
      if (cmd === 'vault_file_encrypted') {
        asked.push(args)
        return false
      }
      throw new Error(`unmocked ipc call: ${cmd}`)
    })
    useVaultStore()
    const wrapper = mount(VaultUnlockDialog, { attachTo: document.body, props: { open: true, path: null } })
    mounted.push(wrapper)
    await flushPromises()
    const input = document.body.querySelector('#unlock-path') as HTMLInputElement
    input.value = '/run/doc/x/vault.wallet'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(asked).toEqual([{ input: { path: '/run/doc/x/vault.wallet' } }])
    expect(document.body.querySelector('#unlock-password')).toBeNull()
  })
})
