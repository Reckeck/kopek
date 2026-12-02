import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { i18n } from '@/shared/config/i18n'

import { mockSettings } from '@/shared/api/mock/vault-data'
import { useSettingsStore } from '@/shared/store/settings'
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

const facts = {
  level: ref('Уровень 1 · пароль'),
  canRaise: ref(true),
  nextLevelLabel: ref('Уровень 2 · PIN'),
  sync: ref(''),
  backup: ref(''),
  backupNow: { isPending: ref(false), mutate: vi.fn() },
}
vi.mock('./use-vault-facts', () => ({ useVaultFacts: () => facts }))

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
    useSettingsStore().vault = { ...mockSettings, ui_level: 'advanced' }
    i18n.global.locale.value = 'ru'
  })

  it('lists one row per place and per vault action on a phone, lock and switch only with a password', () => {
    phone.value = true
    const menu = setup()
    const ids = () => menu.entries.value.map((entry) => entry.id)
    expect(ids()).toEqual([
      'automations',
      'planned',
      'notifications',
      'tools',
      'sync',
      'backup',
      'raise',
      'switch',
      'lock',
      'settings',
      'help',
    ])
    useVaultStore().status = { encrypted: false } as VaultStatus
    expect(ids()).not.toContain('lock')
    expect(ids()).not.toContain('switch')
  })

  it('has no automations or planned row at the simple level, nor before the settings arrive', () => {
    phone.value = true
    const settings = useSettingsStore()
    const menu = setup()
    const ids = () => menu.entries.value.map((entry) => entry.id)
    settings.vault = { ...mockSettings, ui_level: 'simple' }
    expect(ids()).not.toContain('automations')
    expect(ids()).not.toContain('planned')
    expect(ids()[0]).toBe('notifications')
    settings.vault = null
    expect(ids()).not.toContain('automations')
    settings.vault = { ...mockSettings, ui_level: 'advanced' }
    expect(ids().slice(0, 2)).toEqual(['automations', 'planned'])
  })

  it('leaves Settings and Lock to the sidebar on a desktop', () => {
    phone.value = false
    const menu = setup()
    expect(menu.entries.value.map((entry) => entry.id)).toEqual([
      'automations',
      'planned',
      'notifications',
      'tools',
      'sync',
      'backup',
      'raise',
      'switch',
      'help',
    ])
    phone.value = true
  })

  it('groups the rows under labels in the order sections, vault, app', () => {
    const menu = setup()
    expect(menu.groups.value.map((group) => group.label)).toEqual(['Разделы', 'Хранилище', 'Приложение'])
    expect(menu.groups.value.flatMap((group) => group.entries)).toEqual(menu.entries.value)
  })

  it('names the menu after the vault file without its extension, the level under it', () => {
    const menu = setup()
    useVaultStore().status = { encrypted: true, path: '/data/Семья.wallet' } as VaultStatus
    expect(menu.vaultName.value).toBe('Семья')
    expect(menu.vaultLevel.value).toBe('Уровень 1 · пароль')
  })

  it('saves a backup in place, keeping the menu open', () => {
    const menu = setup()
    menu.open.value = true
    menu.entries.value.find((entry) => entry.id === 'backup')?.run()
    expect(facts.backupNow.mutate).toHaveBeenCalledOnce()
    expect(menu.open.value).toBe(true)
  })

  it('relabels the rows when the locale changes', () => {
    const menu = setup()
    const labelsOf = () => menu.entries.value.map((entry) => `${entry.label}|${entry.value ?? ''}`)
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

  it('opens the notification list from its row, then closes the menu', () => {
    const menu = setup()
    menu.open.value = true
    menu.entries.value.find((entry) => entry.id === 'notifications')?.run()
    expect(menu.notificationsOpen.value).toBe(true)
    expect(menu.open.value).toBe(false)
  })
})
