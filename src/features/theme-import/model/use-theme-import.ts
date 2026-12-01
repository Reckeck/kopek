import { useMutation } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import {
  applyUpdate,
  checkUpdate,
  importFromFile,
  loadCustomThemes,
  saveTheme,
  type UpdateCheck,
} from '@/entities/custom-theme'
import { call } from '@/shared/api/ipc'
import { type ValidationResult, validateTheme } from '@/shared/lib/theme/import/validate'
import type { ThemeMode } from '@/shared/lib/theme/types'

/** A read and validated theme that waits for the user's decision; nothing is stored yet. */
export interface ThemePreview {
  source: 'file' | 'url'
  /** File name or address, shown above the validation list. */
  label: string
  text: string
  validation: ValidationResult
  url?: string
  fetchedAt?: string
}

export interface SaveRequest {
  preview: ThemePreview
  /** The mode the user confirmed; the guessed one when the file declared none. */
  mode: ThemeMode
  acceptWarning: boolean
}

const HTTPS = /^https:\/\//i

async function fetchPreview(rawUrl: string): Promise<ThemePreview> {
  const url = rawUrl.trim()
  if (!HTTPS.test(url)) throw new Error('only https addresses are allowed')
  const fetched = await call<ThemeFetchResult>('theme_fetch_url', { url })
  return {
    source: 'url',
    label: url,
    text: fetched.text,
    validation: validateTheme(fetched.text, url),
    url,
    fetchedAt: new Date().toISOString(),
  }
}

async function savePreview({ preview, mode, acceptWarning }: SaveRequest): Promise<ThemeEntry> {
  const { theme } = preview.validation
  if (preview.validation.errors.length > 0 || !theme) throw new Error('the theme has errors')
  const chosen = { ...preview.validation, theme: { ...theme, mode } }
  if (preview.source === 'file') {
    return saveTheme({ text: preview.text, fileName: preview.label, validation: chosen }, { acceptWarning })
  }
  if (preview.validation.contrastWarning && !acceptWarning) throw new Error('contrast warning is not accepted')
  const entry = await call<ThemeEntry>('theme_save', {
    input: {
      text: preview.text,
      name: theme.name,
      mode,
      source: 'url',
      url: preview.url ?? null,
      fetchedAt: preview.fetchedAt ?? null,
      contrastWarning: preview.validation.contrastWarning,
    },
  })
  await loadCustomThemes()
  return entry
}

/** The actions of the import dialog; each reports its outcome through the mutation `meta`. */
export function useThemeImport() {
  const { t } = useI18n()
  return {
    pickFile: useMutation({
      mutationFn: async (): Promise<ThemePreview | null> => {
        const result = await importFromFile()
        return result && { source: 'file', label: result.fileName, text: result.text, validation: result.validation }
      },
      meta: {
        // A closed file dialog is not an event: an empty text shows nothing.
        success: (data) => {
          const preview = data as ThemePreview | null
          return preview ? t('themeImport.read', { name: preview.label }) : ''
        },
        error: 'themeImport.readFailed',
      },
    }),
    fetchUrl: useMutation({
      mutationFn: fetchPreview,
      meta: {
        success: (_data, url) => t('themeImport.fetched', { url: String(url).trim() }),
        error: 'themeImport.fetchFailed',
      },
    }),
    save: useMutation({
      mutationFn: savePreview,
      meta: {
        success: (data) => t('themeImport.saved', { name: (data as ThemeEntry).name }),
        error: 'themeImport.saveFailed',
      },
    }),
    check: useMutation({
      mutationFn: checkUpdate,
      meta: { success: 'themeImport.checked', error: 'themeImport.checkFailed' },
    }),
    apply: useMutation({
      mutationFn: (check: UpdateCheck) => applyUpdate(check, true),
      meta: {
        success: (data) => t('themeImport.updated', { name: (data as ThemeEntry).name }),
        error: 'themeImport.updateFailed',
      },
    }),
  }
}
