import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { setCustomThemes } from '@/shared/lib/theme/registry'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'

import ThemeImportDialog from './ThemeImportDialog.vue'

vi.mock('@/shared/lib/phone', () => ({ useIsPhone: () => ref(false), useCoarsePointer: () => ref(false) }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
const { open } = await import('@tauri-apps/plugin-dialog')

const css = (header: string, overrides: Record<string, string> = {}) =>
  `${header}\n:root {\n${THEME_TOKENS.map((token) => `  ${token}: ${overrides[token] ?? dracula.tokens[token]};`).join('\n')}\n}\n`
const NAMED = '/* name: Mine */\n/* mode: dark */'
const entry = {
  id: 'theme-1',
  name: 'Mine',
  mode: 'dark',
  source: 'file',
  url: null,
  fetchedAt: null,
  contrastWarning: false,
}

let remote = css(NAMED)
function wire() {
  vi.mocked(call).mockImplementation(async (command: string) => {
    if (command === 'theme_import_file') return remote
    if (command === 'theme_fetch_url') return { text: remote, contentTypeWarning: false }
    if (command === 'theme_save') return entry
    if (command === 'theme_list') return []
    if (command === 'theme_read') return css(NAMED)
    if (command === 'theme_delete') return null
    throw new Error(`unexpected ${command}`)
  })
}
const commands = () => vi.mocked(call).mock.calls.map(([command]) => command)
const body = () => document.body

async function mountDialog(props: Record<string, unknown> = {}) {
  const wrapper = mount(ThemeImportDialog, {
    props: { open: true, ...props },
    attachTo: document.body,
    global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] },
  })
  await flushPromises()
  return wrapper
}
function savedInput(): Record<string, unknown> {
  const saved = vi.mocked(call).mock.calls.find(([command]) => command === 'theme_save')
  if (!saved) throw new Error('theme_save was not called')
  return (saved[1] as { input: Record<string, unknown> }).input
}
const find = (selector: string) => body().querySelector<HTMLElement>(selector)
const click = async (selector: string) => {
  find(selector)?.click()
  await flushPromises()
}
async function pickFile(text: string) {
  remote = text
  vi.mocked(open).mockResolvedValue('/tmp/mine.css')
  await click('[data-theme-import-pick]')
}
const saveButton = () => find('[data-theme-import-save]') as HTMLButtonElement

describe('ThemeImportDialog', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    setCustomThemes([])
    wire()
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('offers From file and From URL', async () => {
    await mountDialog()
    expect(body().textContent).toContain('Из файла')
    expect(body().textContent).toContain('По ссылке')
  })

  it('saves a clean file with one click', async () => {
    await mountDialog()
    await pickFile(css(NAMED))
    expect(find('[data-theme-import-clean]')).not.toBeNull()
    await click('[data-theme-import-save]')
    expect(commands()).toContain('theme_save')
  })

  it('shows errors with line:col and keeps Save disabled', async () => {
    await mountDialog()
    await pickFile(`${NAMED}\n:root {\n  --background: not-a-colour;\n}\n`)
    expect(find('[data-theme-import-errors]')?.textContent).toMatch(/\d+:\d+ /)
    expect(saveButton().disabled).toBe(true)
    expect(commands()).not.toContain('theme_save')
  })

  it('blocks foreground on background below 3:1 with its ratio', async () => {
    await mountDialog()
    await pickFile(css(NAMED, { '--foreground': dracula.tokens['--background'] }))
    expect(find('[data-theme-import-blocking]')?.textContent).toMatch(/1\.\d\d:1/)
    expect(saveButton().disabled).toBe(true)
  })

  it('asks «Use anyway» naming the pairs when only contrast warns', async () => {
    await mountDialog()
    await pickFile(css(NAMED, { '--muted-foreground': dracula.tokens['--background'] }))
    expect(find('[data-theme-import-contrast]')).not.toBeNull()
    await click('[data-theme-import-save]')
    expect(commands()).not.toContain('theme_save')
    expect(find('[data-theme-import-confirm]')?.textContent).toContain('--muted-foreground')
    await click('[data-theme-import-save]')
    expect(commands()).toContain('theme_save')
    const input = savedInput()
    expect(input.contrastWarning).toBe(true)
  })

  it('asks the mode when it was guessed and saves the chosen one', async () => {
    await mountDialog()
    await pickFile(css('/* name: Mine */'))
    expect(find('[data-theme-import-mode]')).not.toBeNull()
    await click('[data-theme-import-mode-option="light"]')
    await click('[data-theme-import-save]')
    const input = savedInput()
    expect(input.mode).toBe('light')
  })

  it('does not ask the mode when the file declares it', async () => {
    await mountDialog()
    await pickFile(css(NAMED))
    expect(find('[data-theme-import-mode]')).toBeNull()
  })

  it('refuses http addresses before any call', async () => {
    await mountDialog()
    ;(body().querySelectorAll('[role="tab"]')[1] as HTMLElement).dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true }),
    )
    await flushPromises()
    const field = find('[data-theme-import-url]') as HTMLInputElement
    field.value = 'http://x.test/t.css'
    field.dispatchEvent(new Event('input'))
    await flushPromises()
    await click('[data-theme-import-fetch]')
    expect(commands()).not.toContain('theme_fetch_url')
  })

  it('fetches an https address and stores it with its url', async () => {
    await mountDialog()
    ;(body().querySelectorAll('[role="tab"]')[1] as HTMLElement).dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true }),
    )
    await flushPromises()
    const field = find('[data-theme-import-url]') as HTMLInputElement
    field.value = 'https://x.test/t.css'
    field.dispatchEvent(new Event('input'))
    await flushPromises()
    await click('[data-theme-import-fetch]')
    expect(commands()).toContain('theme_fetch_url')
    await click('[data-theme-import-save]')
    const input = savedInput()
    expect(input).toMatchObject({ source: 'url', url: 'https://x.test/t.css' })
  })

  it('shows the diff of an update and applies it only after a click', async () => {
    const stored = { ...entry, source: 'url', url: 'https://x.test/t.css' }
    vi.mocked(call).mockImplementation(async (command: string) => {
      if (command === 'theme_list') return [stored]
      if (command === 'theme_read') return css(NAMED)
      if (command === 'theme_fetch_url') return { text: css(NAMED, { '--radius': '3px' }), contentTypeWarning: false }
      if (command === 'theme_save') return { ...stored, id: 'theme-2' }
      if (command === 'theme_delete') return null
      throw new Error(`unexpected ${command}`)
    })
    await mountDialog({ updateId: 'theme-1' })
    await flushPromises()
    expect(find('[data-theme-import-change]')?.textContent).toContain('--radius')
    expect(commands()).not.toContain('theme_save')
    await click('[data-theme-import-save]')
    expect(commands()).toContain('theme_save')
    expect(commands()).toContain('theme_delete')
  })
})
