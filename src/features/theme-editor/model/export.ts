import { ThemeSaveRefused } from '@/entities/custom-theme'
import { call } from '@/shared/api/ipc'

import { draftText, isSavable, type ThemeDraft, validateDraft } from './draft'

/**
 * CE5: writes the draft as an importable `.css` through the native save dialog (in Rust: the webview cannot
 * write files). The path comes only from the dialog; `null` when it is closed. A draft with errors is refused.
 */
export async function exportDraft(draft: ThemeDraft): Promise<string | null> {
  if (!isSavable(draft, validateDraft(draft))) throw new ThemeSaveRefused('errors')
  return call<string | null>('theme_export_file', { text: draftText(draft), fileName: draft.name.trim() })
}
