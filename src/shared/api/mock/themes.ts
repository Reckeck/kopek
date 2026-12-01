/** Commands: custom themes kept per device. The browser mock keeps them in memory with the Rust limits. */

import { resolve } from './core'
import type { MockCommands } from './core'

/** Largest theme text, in bytes (as `MAX_THEME_BYTES` in Rust). */
export const MOCK_MAX_THEME_BYTES = 64 * 1024
/** Most custom themes on a device (as `MAX_THEMES` in Rust). */
export const MOCK_MAX_THEMES = 50

const SAMPLE_CSS = ':root {\n  --background: #ffffff;\n  --foreground: #111111;\n}\n'

const entries: ThemeEntry[] = []
const texts = new Map<string, string>()
/** Texts the URL "returns"; anything else answers the sample. */
const pages = new Map<string, string>()
let pickedFile: { fileName: string; text: string } | null = { fileName: 'sample.css', text: SAMPLE_CSS }
let counter = 0

const invalid = (message: string) => Promise.reject({ code: 'INVALID_INPUT', message })
const byteLength = (text: string) => new TextEncoder().encode(text).length

/** Test hook: the file the next dialog "picks"; `null` = the dialog is closed. */
export function setMockThemeFile(picked: { fileName: string; text: string } | null) {
  pickedFile = picked
}

/** Test hook: what the URL serves. */
export function setMockThemeUrl(url: string, text: string) {
  pages.set(url, text)
}

/** Test hook: forget every stored theme and hooked text. */
export function resetMockThemes() {
  entries.length = 0
  texts.clear()
  pickedFile = { fileName: 'sample.css', text: SAMPLE_CSS }
  pages.clear()
  counter = 0
}

function save(input: ThemeSaveInput): Promise<ThemeEntry> {
  if (!['light', 'dark'].includes(input.mode)) return invalid('mode must be light or dark')
  if (!['file', 'url', 'editor'].includes(input.source)) return invalid('source must be file, url or editor')
  if (!input.name.trim()) return invalid('the theme name is empty')
  if (byteLength(input.text) > MOCK_MAX_THEME_BYTES) return invalid('the theme is larger than 64 KiB')
  if (entries.length >= MOCK_MAX_THEMES) return invalid('at most 50 themes')
  counter += 1
  const entry: ThemeEntry = {
    id: `theme-mock${counter}`,
    name: input.name.trim(),
    mode: input.mode,
    source: input.source,
    url: input.url ?? null,
    fetchedAt: input.fetchedAt ?? null,
    contrastWarning: input.contrastWarning ?? false,
  }
  entries.push(entry)
  texts.set(entry.id, input.text)
  return resolve(entry)
}

function sized(text: string): Promise<string> {
  return byteLength(text) > MOCK_MAX_THEME_BYTES ? invalid('the theme is larger than 64 KiB') : resolve(text)
}

export const themesCommands: MockCommands = {
  theme_list: () => resolve(entries),
  theme_save: ({ body }) => save(body as unknown as ThemeSaveInput),
  theme_read: ({ args }) => {
    const text = texts.get(String(args?.id))
    return text === undefined ? invalid('unknown theme') : resolve(text)
  },
  theme_delete: ({ args }) => {
    const id = String(args?.id)
    const index = entries.findIndex((entry) => entry.id === id)
    if (index >= 0) entries.splice(index, 1)
    texts.delete(id)
    return resolve(null)
  },
  theme_import_file: async () => {
    if (!pickedFile) return null
    const text = await sized(pickedFile.text)
    return { fileName: pickedFile.fileName, text }
  },
  theme_export_file: ({ args }) => sized(String(args?.text)).then(() => `/mock/${String(args?.fileName)}.css`),
  theme_fetch_url: async ({ args }) => {
    const url = String(args?.url)
    if (!url.startsWith('https://')) return invalid('only https addresses are allowed')
    const text = await sized(pages.get(url) ?? SAMPLE_CSS)
    return { text, contentTypeWarning: false }
  },
}
