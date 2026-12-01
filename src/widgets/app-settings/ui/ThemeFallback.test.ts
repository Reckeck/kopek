import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { loadCustomThemes } from '@/entities/custom-theme'
import { appSettingsOutsideCommands } from '@/shared/api/mock/commands-app'
import { resetMockThemes, themesCommands } from '@/shared/api/mock/themes'
import { mockAppSettings } from '@/shared/api/mock/vault-data'
import { notify } from '@/shared/lib/notify'
import { useTheme } from '@/shared/lib/theme'
import { getTheme, setCustomThemes } from '@/shared/lib/theme/registry'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'
import { useThemeFallback } from '@/shared/lib/theme/use-theme'
import { useSettingsStore } from '@/shared/store/settings'

const failures = new Set<string>()

vi.mock('@/shared/api/ipc', () => ({
  call: vi.fn(async (cmd: string, args?: { input?: unknown }) => {
    if (failures.has(cmd)) throw new Error(`${cmd} failed`)
    const handler = appSettingsOutsideCommands[cmd] ?? themesCommands[cmd]
    if (!handler) throw new Error(`unmocked ipc call: ${cmd}`)
    return handler({ cmd, args, body: args?.input } as never)
  }),
}))
vi.mock('@/shared/lib/notify', () => ({ notify: { saved: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const hex = (digits: string): string => `${String.fromCharCode(35)}${digits}`
const flush = () => new Promise((resolve) => setTimeout(resolve))
const tokenText = (overrides: Record<string, string> = {}) =>
  `/* name: Broken */\n/* mode: dark */\n:root {\n${THEME_TOKENS.map((token) => `  ${token}: ${overrides[token] ?? dracula.tokens[token]};`).join('\n')}\n}\n`

async function save(text: string): Promise<ThemeEntry> {
  const input = {
    text,
    name: 'Broken',
    mode: 'dark',
    source: 'file',
    url: null,
    fetchedAt: null,
    contrastWarning: false,
  }
  return (await themesCommands.theme_save({ cmd: 'theme_save', body: input } as never)) as ThemeEntry
}

async function startApp(settings: Record<string, unknown>) {
  setActivePinia(createPinia())
  Object.assign(mockAppSettings, { theme: 'dark', theme_id: null, theme_light_id: null, theme_dark_id: null }, settings)
  const store = useSettingsStore()
  const App = defineComponent({
    setup() {
      useTheme()
      useThemeFallback(loadCustomThemes)
      return () => h('div', { id: 'app' })
    },
  })
  const wrapper = mount(App)
  await store.loadApp()
  await vi.waitFor(() => expect(store.app).not.toBeNull())
  await flush()
  await flush()
  return { wrapper, store }
}

describe('startup theme fallback', () => {
  beforeEach(() => {
    resetMockThemes()
    setCustomThemes([])
    failures.clear()
    vi.mocked(notify.warning).mockClear()
    document.documentElement.removeAttribute('data-theme')
  })
  afterEach(() => document.body.replaceChildren())

  async function expectFallback(
    wrapper: { find: (selector: string) => { exists: () => boolean } },
    store: ReturnType<typeof useSettingsStore>,
    name: string,
  ) {
    expect(wrapper.find('#app').exists()).toBe(true)
    await vi.waitFor(() => expect(store.themeId).toBeNull())
    expect(store.theme).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.style.getPropertyValue('--background')).toBe(
      getTheme('default-dark')?.tokens['--background'],
    )
    expect(notify.warning).toHaveBeenCalledTimes(1)
    expect(vi.mocked(notify.warning).mock.calls[0][0]).toContain(name)
  }

  it('applies a valid stored custom theme and says nothing', async () => {
    const entry = await save(tokenText())
    const { store } = await startApp({ theme_id: entry.id })
    expect(store.themeId).toBe(entry.id)
    expect(notify.warning).not.toHaveBeenCalled()
  })

  it('corrupt stored text falls back to Default and names the theme', async () => {
    const entry = await save('not css {{')
    const { wrapper, store } = await startApp({ theme_id: entry.id })
    await expectFallback(wrapper, store, 'Broken')
  })

  it('a missing file falls back to Default', async () => {
    const entry = await save(tokenText())
    failures.add('theme_read')
    const { wrapper, store } = await startApp({ theme_id: entry.id })
    await expectFallback(wrapper, store, 'Broken')
  })

  it('an unreadable index falls back to Default naming the stored id', async () => {
    failures.add('theme_list')
    const { wrapper, store } = await startApp({ theme_id: 'theme-gone' })
    await expectFallback(wrapper, store, 'theme-gone')
  })

  it('a theme below 3:1 foreground on background is not applied', async () => {
    const entry = await save(tokenText({ '--background': hex('777777'), '--foreground': hex('808080') }))
    const { wrapper, store } = await startApp({ theme_id: entry.id })
    await expectFallback(wrapper, store, 'Broken')
  })

  it('clears a failed Auto slot and keeps the other', async () => {
    const entry = await save('not css {{')
    const { store } = await startApp({ theme: 'auto', theme_light_id: 'nord-snow-storm', theme_dark_id: entry.id })
    await vi.waitFor(() => expect(store.themeDarkId).toBeNull())
    expect(store.themeLightId).toBe('nord-snow-storm')
  })
})
