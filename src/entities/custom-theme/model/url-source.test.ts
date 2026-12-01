import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'
import { setCustomThemes } from '@/shared/lib/theme/registry'

import { applyUpdate, checkUpdate, importFromUrl } from './url-source'

const css = (overrides: Record<string, string> = {}) =>
  `/* name: Mine */\n/* mode: dark */\n:root {\n${THEME_TOKENS.map((token) => `  ${token}: ${overrides[token] ?? dracula.tokens[token]};`).join('\n')}\n}\n`

const entry = {
  id: 'theme-1',
  name: 'Mine',
  mode: 'dark',
  source: 'url',
  url: 'https://x.test/t.css',
  fetchedAt: 'old',
  contrastWarning: false,
}
let remote = css()
const stored = css()

function wire() {
  vi.mocked(call).mockImplementation(async (command: string) => {
    if (command === 'theme_fetch_url') return { text: remote, contentTypeWarning: false }
    if (command === 'theme_save') return { ...entry, id: 'theme-2' }
    if (command === 'theme_list') return [entry]
    if (command === 'theme_read') return stored
    if (command === 'theme_delete') return null
    throw new Error(`unexpected ${command}`)
  })
}
const commands = () => vi.mocked(call).mock.calls.map(([command]) => command)

describe('url source', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    setCustomThemes([])
    remote = css()
    wire()
  })

  it('rejects non-https before any call', async () => {
    await expect(importFromUrl('http://x.test/t.css')).rejects.toThrow(/https/)
    expect(call).not.toHaveBeenCalled()
  })

  it('fetches, validates and stores text, url and fetch time', async () => {
    const result = await importFromUrl('https://x.test/t.css')
    expect(result.entry?.id).toBe('theme-2')
    expect(call).toHaveBeenCalledWith(
      'theme_save',
      expect.objectContaining({
        input: expect.objectContaining({
          source: 'url',
          url: 'https://x.test/t.css',
          text: remote,
          fetchedAt: expect.any(String),
        }),
      }),
    )
  })

  it('stores nothing when the text has errors', async () => {
    remote = 'not css {'
    const result = await importFromUrl('https://x.test/t.css')
    expect(result.entry).toBeUndefined()
    expect(commands()).not.toContain('theme_save')
  })

  it('checkUpdate reports changed tokens and applyUpdate needs confirmation', async () => {
    remote = css({ '--primary': `#${'ff'}0000` })
    const check = await checkUpdate('theme-1')
    expect(check.changedTokens.map((change) => change.token)).toEqual(['--primary'])
    expect(check.applicable).toBe(true)
    await expect(applyUpdate(check, false)).rejects.toThrow(/confirmed/)
    expect(commands()).not.toContain('theme_save')
    await applyUpdate(check, true)
    expect(call).toHaveBeenCalledWith('theme_delete', { id: 'theme-1' })
  })

  it('refuses to check a theme without an address', async () => {
    vi.mocked(call).mockImplementation(async () => [{ ...entry, url: null }])
    await expect(checkUpdate('theme-1')).rejects.toThrow(/address/)
  })
})

describe('no background fetching', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    wire()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('does not fetch on load or on a timer', async () => {
    await import('./url-source')
    await vi.advanceTimersByTimeAsync(7 * 24 * 60 * 60 * 1000)
    expect(commands()).not.toContain('theme_fetch_url')
    await checkUpdate('theme-1')
    expect(commands().filter((command) => command === 'theme_fetch_url')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
    expect(commands().filter((command) => command === 'theme_fetch_url')).toHaveLength(1)
  })
})
