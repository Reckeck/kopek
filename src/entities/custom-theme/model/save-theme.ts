import { call } from '@/shared/api/ipc'
import { loadCustomThemes } from './theme-source'
import type { ImportResult } from './import-file'

export interface SaveOptions {
  /** The user confirmed «Use anyway» for non-blocking contrast warnings. */
  acceptWarning?: boolean
}

export class ThemeSaveRefused extends Error {
  constructor(readonly reason: 'errors' | 'contrast-warning') {
    super(`theme not saved: ${reason}`)
  }
}

/**
 * Stores a validated file. Errors (including the blocking 3:1 foreground on background) never save,
 * a contrast warning saves only when accepted and is then kept as `contrastWarning`.
 */
export async function saveTheme(result: ImportResult, options: SaveOptions = {}): Promise<ThemeEntry> {
  const { validation } = result
  if (validation.errors.length > 0 || !validation.theme) throw new ThemeSaveRefused('errors')
  if (validation.contrastWarning && !options.acceptWarning) throw new ThemeSaveRefused('contrast-warning')
  const entry = await call<ThemeEntry>('theme_save', {
    input: {
      text: result.text,
      name: validation.theme.name,
      mode: validation.theme.mode,
      source: 'file',
      url: null,
      fetchedAt: null,
      contrastWarning: validation.contrastWarning,
    },
  })
  await loadCustomThemes()
  return entry
}
