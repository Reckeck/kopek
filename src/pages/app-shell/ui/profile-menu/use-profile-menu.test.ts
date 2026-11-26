import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { i18n } from '@/shared/config/i18n'

import { useVaultStore } from '@/shared/store/vault'

import { useProfileMenu } from './use-profile-menu'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), currentRoute: { value: { query: {} } } }) }))

const syncState = {
  enabled: ref(true),
  busy: ref(false),
  unreliable: ref(false),
  connected: ref(false),
  label: ref(''),
}
vi.mock('@/features/vault-sync', () => ({ useSyncIndicator: () => syncState }))

function setup() {
  let api!: ReturnType<typeof useProfileMenu>
  mount(
    defineComponent({
      setup() {
        api = useProfileMenu()
        return () => null
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } },
  )
  return api
}

describe('useProfileMenu', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    i18n.global.locale.value = 'ru'
  })

  it('lists the six rows of the board in order, lock only with a password', () => {
    const menu = setup()
    const ids = () => menu.entries.value.map((entry) => entry.id)
    expect(ids()).toEqual(['settings', 'rules', 'automations', 'sync', 'tools', 'lock'])
    useVaultStore().status = { encrypted: false } as VaultStatus
    expect(ids()).not.toContain('lock')
  })

  it('relabels the rows when the locale changes', () => {
    const menu = setup()
    const labelsOf = () => menu.entries.value.map((entry) => `${entry.label}|${entry.hint ?? ''}`)
    const russian = labelsOf()
    i18n.global.locale.value = 'en'
    expect(labelsOf()).not.toEqual(russian)
    i18n.global.locale.value = 'ru'
  })

  it('opens on the main list even if it was closed on the vault actions', async () => {
    const menu = setup()
    menu.view.value = 'vault'
    menu.open.value = true
    await nextTick()
    expect(menu.view.value).toBe('main')
  })

  it('lights the dot for unreliable sync, only with sync enabled', () => {
    const menu = setup()
    syncState.unreliable.value = false
    expect(menu.attention.value).toBe(false)
    syncState.enabled.value = true
    syncState.unreliable.value = true
    expect(menu.attention.value).toBe(true)
    syncState.enabled.value = false
    expect(menu.attention.value).toBe(false)
    syncState.enabled.value = true
    syncState.unreliable.value = false
  })
})
