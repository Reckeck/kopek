import { call } from '@/shared/api/ipc'
import { setCustomThemes } from '@/shared/lib/theme/registry'
import type { Theme } from '@/shared/lib/theme/types'
import { validateTheme } from '@/shared/lib/theme/import/validate'

/** Builds a theme from a stored entry: the text is validated again, only the token map is kept. */
function toTheme(entry: ThemeEntry, text: string): Theme | null {
  const { theme } = validateTheme(text, entry.name)
  if (!theme || (entry.mode !== 'light' && entry.mode !== 'dark')) return null
  return { id: entry.id, name: entry.name, mode: entry.mode, tokens: theme.tokens }
}

async function readTheme(entry: ThemeEntry): Promise<Theme | null> {
  try {
    return toTheme(entry, await call<string>('theme_read', { id: entry.id }))
  } catch {
    // An unreadable or invalid file simply does not appear; its id falls back to Default.
    return null
  }
}

/** Loads the custom themes of this device into the lookup used by `useTheme`. */
export async function loadCustomThemes(): Promise<ThemeEntry[]> {
  const entries = await call<ThemeEntry[]>('theme_list')
  const themes = await Promise.all(entries.map(readTheme))
  setCustomThemes(themes.filter((theme): theme is Theme => theme !== null))
  return entries
}
