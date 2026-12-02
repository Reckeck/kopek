import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appSettingsOutsideCommands } from '@/shared/api/mock/commands-app'
import { resetMockThemes, MOCK_MAX_THEMES, themesCommands } from '@/shared/api/mock/themes'
import { mockAppSettings } from '@/shared/api/mock/vault-data'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'
import { useSettingsStore } from '@/shared/store/settings'

import AppearanceSettings from './AppearanceSettings.vue'

vi.mock('@/shared/api/ipc', () => ({
  call: vi.fn(async (cmd: string, args?: { input?: unknown }) => {
    const handler = appSettingsOutsideCommands[cmd] ?? themesCommands[cmd]
    if (!handler) throw new Error(`unmocked ipc call: ${cmd}`)
    return handler({ cmd, args, body: args?.input } as never)
  }),
}))

vi.mock('@/shared/lib/notify', () => ({ notify: { saved: vi.fn(), error: vi.fn() } }))

const mounted: { unmount: () => void }[] = []
const flush = () => new Promise((resolve) => setTimeout(resolve))

async function mountModal(settings: Record<string, unknown>, level: UiLevel = 'advanced') {
  setActivePinia(createPinia())
  Object.assign(mockAppSettings, { theme_id: null, theme_light_id: null, theme_dark_id: null }, settings)
  const store = useSettingsStore()
  await store.loadApp()
  store.vault = { ui_level: level } as Settings
  const wrapper = mount(AppearanceSettings, {
    attachTo: document.body,
    // The host persists the patch; here the store stands in for it.
    props: { onChange: (patch: Partial<UpdateAppSettingsInput>) => void store.updateApp(patch) },
    global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] },
  })
  mounted.push(wrapper)
  await flush()
  return { wrapper, store }
}

const checkedId = (root: { find: (selector: string) => { attributes: (name: string) => string | undefined } }) =>
  root.find('[aria-checked="true"]').attributes('data-theme-id')

describe('Appearance settings', () => {
  afterEach(() => {
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
  })

  beforeEach(() => {
    document.body.innerHTML = ''
    resetMockThemes()
  })

  it('shows Default selected for a user with no ids (TP8)', async () => {
    const { wrapper } = await mountModal({ theme: 'light' })
    expect(checkedId(wrapper)).toBe('default-light')
  })

  it('under Dark shows one picker of dark themes and persists themeId at once', async () => {
    const { wrapper, store } = await mountModal({ theme: 'dark' })
    const radios = wrapper.findAll('[role="radio"]')
    expect(wrapper.findAll('[role="radiogroup"]')).toHaveLength(1)
    expect(radios.every((radio) => radio.attributes('data-theme-id')?.length)).toBe(true)
    await wrapper.find('[data-theme-id="dracula"]').trigger('click')
    await vi.waitFor(() => expect(store.themeId).toBe('dracula'))
    expect(checkedId(wrapper)).toBe('dracula')
  })

  it('under Auto two pickers persist the light and the dark slot, keeping themeId', async () => {
    const { wrapper, store } = await mountModal({ theme: 'auto', theme_id: 'nord' })
    expect(wrapper.findAll('[role="radiogroup"]')).toHaveLength(2)
    const lightId = wrapper
      .find('[data-slot="light"] [role="radio"]:not([aria-checked="true"])')
      .attributes('data-theme-id')
    const darkId = wrapper
      .find('[data-slot="dark"] [role="radio"]:not([aria-checked="true"])')
      .attributes('data-theme-id')
    await wrapper.find(`[data-slot="light"] [data-theme-id="${lightId}"]`).trigger('click')
    await wrapper.find(`[data-slot="dark"] [data-theme-id="${darkId}"]`).trigger('click')
    await vi.waitFor(() => expect(store.themeDarkId).toBe(darkId))
    expect(store.themeLightId).toBe(lightId)
    expect(store.themeId).toBe('nord')
  })

  const themeText = `:root {\n${THEME_TOKENS.map((token) => `  ${token}: ${dracula.tokens[token]};`).join('\n')}\n}\n`
  async function seedTheme(name: string, contrastWarning = false) {
    const input = { text: themeText, name, mode: 'dark', source: 'file', url: null, fetchedAt: null, contrastWarning }
    return (await themesCommands.theme_save({ cmd: 'theme_save', body: input } as never)) as ThemeEntry
  }

  it('lists a custom theme in the Auto dark slot and persists it', async () => {
    const entry = await seedTheme('Mine', true)
    const { wrapper, store } = await mountModal({ theme: 'auto' })
    await vi.waitFor(() => expect(wrapper.find(`[data-slot="dark"] [data-theme-id="${entry.id}"]`).exists()).toBe(true))
    expect(wrapper.find(`[data-slot="light"] [data-theme-id="${entry.id}"]`).exists()).toBe(false)
    expect(wrapper.find('[data-slot="dark"] [data-contrast-badge]').exists()).toBe(true)
    await wrapper.find(`[data-slot="dark"] [data-theme-id="${entry.id}"]`).trigger('click')
    await vi.waitFor(() => expect(store.themeDarkId).toBe(entry.id))
  })

  it('asks before deleting and returns the slot to Default', async () => {
    const entry = await seedTheme('Mine')
    const { wrapper, store } = await mountModal({ theme: 'dark', theme_id: entry.id })
    await vi.waitFor(() => expect(wrapper.find('[data-theme-delete]').exists()).toBe(true))
    await wrapper.find('[data-theme-delete]').trigger('click')
    await flush()
    expect(document.body.textContent).toContain('Mine')
    const confirm = [...document.body.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Удалить',
    )
    expect(confirm).toBeTruthy()
    confirm?.click()
    await vi.waitFor(() => expect(store.themeId).toBeNull())
    await vi.waitFor(() => expect(wrapper.find('[data-theme-delete]').exists()).toBe(false))
    expect(checkedId(wrapper)).toBe('default-dark')
  })

  it('disables Import at the limit with a reason', async () => {
    for (let index = 0; index < MOCK_MAX_THEMES; index++) await seedTheme(`T${index}`)
    const { wrapper } = await mountModal({ theme: 'dark' })
    await vi.waitFor(() => expect(wrapper.find('[data-theme-limit]').exists()).toBe(true))
    expect(wrapper.find('[data-theme-import]').attributes('disabled')).toBeDefined()
  })

  it('opens the import dialog', async () => {
    const { wrapper } = await mountModal({ theme: 'dark' })
    expect(wrapper.find('[data-theme-import]').attributes('disabled')).toBeUndefined()
    await wrapper.find('[data-theme-import]').trigger('click')
    await flush()
    expect(document.body.textContent).toContain('Импорт темы')
  })

  it('keeps Import for the advanced level; picking and reset stay at the simple one', async () => {
    const { wrapper } = await mountModal({ theme: 'dark' }, 'simple')
    expect(wrapper.find('[data-theme-import]').exists()).toBe(false)
    expect(wrapper.find('[data-theme-reset]').exists()).toBe(true)
    expect(wrapper.find('[role="radio"]').exists()).toBe(true)
  })

  it('Reset to default is always enabled, clears the slots and keeps the mode', async () => {
    const { wrapper, store } = await mountModal({
      theme: 'auto',
      theme_id: 'nord',
      theme_light_id: 'nord-snow-storm',
      theme_dark_id: 'dracula',
    })
    const reset = wrapper.find('[data-theme-reset]')
    expect(reset.attributes('disabled')).toBeUndefined()
    await reset.trigger('click')
    await vi.waitFor(() => expect(store.themeDarkId).toBeNull())
    expect(store.themeLightId).toBeNull()
    expect(store.themeId).toBeNull()
    expect(store.theme).toBe('auto')
  })
})
