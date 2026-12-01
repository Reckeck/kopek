import { beforeEach, describe, expect, it } from 'vitest'

import {
  MOCK_MAX_THEMES,
  MOCK_MAX_THEME_BYTES,
  resetMockThemes,
  setMockThemeFile,
  setMockThemeUrl,
  themesCommands,
} from './themes'

const run = (cmd: string, args?: Record<string, unknown>, body?: Record<string, unknown>) =>
  themesCommands[cmd]?.({ cmd, args, body })
const input = (patch: Record<string, unknown> = {}) => ({
  text: ':root { --background: #fff; }',
  name: 'Mine',
  mode: 'light',
  source: 'editor',
  ...patch,
})
const save = (patch?: Record<string, unknown>) => run('theme_save', undefined, input(patch)) as Promise<{ id: string }>

describe('themes mock', () => {
  beforeEach(resetMockThemes)

  it('saves, lists, reads and deletes a theme', async () => {
    const entry = await save()
    expect(entry.id).toMatch(/^theme-/)
    expect(await run('theme_list')).toHaveLength(1)
    expect(await run('theme_read', { id: entry.id })).toBe(input().text)
    await run('theme_delete', { id: entry.id })
    expect(await run('theme_list')).toEqual([])
    await expect(run('theme_delete', { id: entry.id })).resolves.toBeNull()
    await expect(run('theme_read', { id: entry.id })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })

  it('refuses a bad mode, source or empty name', async () => {
    await expect(save({ mode: 'blue' })).rejects.toBeDefined()
    await expect(save({ source: 'cloud' })).rejects.toBeDefined()
    await expect(save({ name: '  ' })).rejects.toBeDefined()
  })

  it('caps the saved text at 64 KiB', async () => {
    await expect(save({ text: 'a'.repeat(MOCK_MAX_THEME_BYTES) })).resolves.toBeDefined()
    await expect(save({ text: 'a'.repeat(MOCK_MAX_THEME_BYTES + 1) })).rejects.toBeDefined()
  })

  it('refuses the 51st theme', async () => {
    for (let count = 0; count < MOCK_MAX_THEMES; count += 1) await save()
    await expect(save()).rejects.toBeDefined()
  })

  it('import-file reads the hooked text and enforces the cap', async () => {
    setMockThemeFile({ fileName: 'a.css', text: 'x' })
    expect(await run('theme_import_file')).toEqual({ fileName: 'a.css', text: 'x' })
    setMockThemeFile({ fileName: 'big.css', text: 'a'.repeat(MOCK_MAX_THEME_BYTES + 1) })
    await expect(run('theme_import_file')).rejects.toBeDefined()
    setMockThemeFile(null)
    expect(await run('theme_import_file')).toBeNull()
  })

  it('export-file answers a path and enforces the cap', async () => {
    expect(await run('theme_export_file', { text: 'x', fileName: 'Mine' })).toBe('/mock/Mine.css')
    await expect(
      run('theme_export_file', { text: 'a'.repeat(MOCK_MAX_THEME_BYTES + 1), fileName: 'Big' }),
    ).rejects.toBeDefined()
  })

  it('fetch-url takes https only and enforces the cap', async () => {
    await expect(run('theme_fetch_url', { url: 'http://example.test/t.css' })).rejects.toBeDefined()
    setMockThemeUrl('https://example.test/t.css', 'y')
    expect(await run('theme_fetch_url', { url: 'https://example.test/t.css' })).toEqual({
      text: 'y',
      contentTypeWarning: false,
    })
    setMockThemeUrl('https://example.test/big.css', 'a'.repeat(MOCK_MAX_THEME_BYTES + 1))
    await expect(run('theme_fetch_url', { url: 'https://example.test/big.css' })).rejects.toBeDefined()
  })
})
