import { call } from '@/shared/api/ipc'
import { type ValidationResult, validateTheme } from '@/shared/lib/theme/import/validate'

export interface ImportResult {
  text: string
  fileName: string
  validation: ValidationResult
}

/** The backend opens the `.css` dialog itself and reads the file (64 KiB cap); the path never reaches the frontend. `null` when the dialog is closed. */
export async function importFromFile(): Promise<ImportResult | null> {
  const picked = await call<ThemeFilePicked | null>('theme_import_file')
  if (!picked) return null
  return { text: picked.text, fileName: picked.fileName, validation: validateTheme(picked.text, picked.fileName) }
}
