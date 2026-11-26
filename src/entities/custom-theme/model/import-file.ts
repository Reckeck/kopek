import { open } from '@tauri-apps/plugin-dialog'

import { call } from '@/shared/api/ipc'
import { type ValidationResult, validateTheme } from '@/shared/lib/theme/import/validate'

export interface ImportResult {
  text: string
  fileName: string
  validation: ValidationResult
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

/** Opens the `.css` dialog, reads the file through the backend (64 KiB cap) and validates it; `null` when the dialog is closed. */
export async function importFromFile(): Promise<ImportResult | null> {
  const path = await open({ multiple: false, directory: false, filters: [{ name: 'CSS', extensions: ['css'] }] })
  if (typeof path !== 'string') return null
  const text = await call<string>('theme_import_file', { path })
  const fileName = baseName(path)
  return { text, fileName, validation: validateTheme(text, fileName) }
}
