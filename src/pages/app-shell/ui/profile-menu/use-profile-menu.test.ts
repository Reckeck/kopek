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

const phone = ref(true)
vi.mock('@/shared/lib/phone', () => ({ useIsPhone: () => phone }))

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

  it('lists the six rows of the board on a phone, lock only with a password', () => {
    phone.value = true
    const menu = setup()
    const ids = () => menu.entries.value.map((entry) => entry.id)
    expect(ids()).toEqual(['settings', 'rules', 'automations', 'sync', 'tools', 'lock'])
    useVaultStore().status = { encrypted: false } as VaultStatus
    expect(ids()).not.toContain('lock')
  })

  it('leaves Settings and Lock to the sidebar on a desktop', () => {
    phone.value = false
    const menu = setup()
    expect(menu.entries.value.map((entry) => entry.id)).toEqual(['rules', 'automations', 'sync', 'tools'])
    phone.value = true
  })

  it('relabels the rows when the locale changes', () => {
    const menu = setup()
    const labelsOf = () => menu.entries.value.map((entry) => `${entry.label}|${entry.hint ?? ''}`)
    const russian = labelsOf()
    i18n.global.locale.value = 'en'
    expect(labelsOf()).not.toEqual(russian)
    i18n.global.locale.value = 'ru'
  })

  it('reads the vault history when it opens', async () => {
    const menu = setup()
    const vault = useVaultStore()
    const load = vi.spyOn(vault, 'loadRecents').mockResolvedValue()
    menu.open.value = true
    await nextTick()
    expect(load).toHaveBeenCalled()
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
