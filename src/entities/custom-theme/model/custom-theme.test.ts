import { open } from '@tauri-apps/plugin-dialog'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'
import { getTheme, setCustomThemes } from '@/shared/lib/theme/registry'

import { type ImportResult, importFromFile } from './import-file'
import { ThemeSaveRefused, saveTheme } from './save-theme'
import { loadCustomThemes } from './theme-source'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))

const allTokens = (overrides: Record<string, string> = {}) =>
  THEME_TOKENS.map((token) => `  ${token}: ${overrides[token] ?? dracula.tokens[token]};`).join('\n')
const css = (overrides?: Record<string, string>) =>
  `/* name: Mine */\n/* mode: dark */\n:root {\n${allTokens(overrides)}\n}\n`

function answer(text: string) {
  vi.mocked(open).mockResolvedValue('/home/u/mine.css')
  vi.mocked(call).mockImplementation(async (command: string) => {
    if (command === 'theme_import_file') return text
    if (command === 'theme_save') return { id: 'theme-1', name: 'Mine', mode: 'dark', source: 'file' }
    if (command === 'theme_list') return [{ id: 'theme-1', name: 'Mine', mode: 'dark', source: 'file' }]
    if (command === 'theme_read') return text
    throw new Error(`unexpected ${command}`)
  })
}

const hex = (digits: string): string => `${String.fromCharCode(35)}${digits}`

describe('custom theme import and save', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    vi.mocked(open).mockReset()
    setCustomThemes([])
  })

  it('opens the css dialog, reads through theme_import_file and validates', async () => {
    answer(css())
    const result = await importFromFile()
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ filters: [{ name: 'CSS', extensions: ['css'] }] }))
    expect(call).toHaveBeenCalledWith('theme_import_file', { path: '/home/u/mine.css' })
    expect(result?.fileName).toBe('mine.css')
    expect(result?.validation.errors).toEqual([])
    expect(result?.validation.theme?.name).toBe('Mine')
  })

  it('returns null when the dialog is closed', async () => {
    vi.mocked(open).mockResolvedValue(null)
    expect(await importFromFile()).toBeNull()
    expect(call).not.toHaveBeenCalled()
  })

  it('saves a clean theme and makes it resolvable', async () => {
    answer(css())
    const entry = await saveTheme((await importFromFile()) as ImportResult)
    expect(entry.id).toBe('theme-1')
    expect(call).toHaveBeenCalledWith(
      'theme_save',
      expect.objectContaining({
        input: expect.objectContaining({ source: 'file', mode: 'dark', contrastWarning: false }),
      }),
    )
    expect(getTheme('theme-1')?.mode).toBe('dark')
  })

  it('refuses a result with errors, including the blocking 3:1 pair, even when accepted', async () => {
    answer(css({ '--background': hex('777777'), '--foreground': hex('808080') }))
    const result = (await importFromFile()) as ImportResult
    expect(result.validation.errors.length).toBeGreaterThan(0)
    await expect(saveTheme(result, { acceptWarning: true })).rejects.toBeInstanceOf(ThemeSaveRefused)
    expect(call).not.toHaveBeenCalledWith('theme_save', expect.anything())
  })

  it('refuses a contrast warning unless accepted, then stores contrastWarning', async () => {
    answer(css({ '--muted-foreground': hex('4a4f4c') }))
    const result = (await importFromFile()) as ImportResult
    expect(result.validation.errors).toEqual([])
    expect(result.validation.contrastWarning).toBe(true)
    await expect(saveTheme(result)).rejects.toMatchObject({ reason: 'contrast-warning' })
    await saveTheme(result, { acceptWarning: true })
    expect(call).toHaveBeenCalledWith(
      'theme_save',
      expect.objectContaining({ input: expect.objectContaining({ contrastWarning: true }) }),
    )
  })

  it('loadCustomThemes skips a stored theme that no longer validates', async () => {
    answer('not css {{')
    await loadCustomThemes()
    expect(getTheme('theme-1')).toBeUndefined()
  })
})
