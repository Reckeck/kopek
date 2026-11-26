import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { validateTheme } from '@/shared/lib/theme/import/validate'
import { dracula } from '@/shared/lib/theme/themes/dracula'

import { createDraft, draftText } from './draft'
import { exportDraft } from './export'

describe('exportDraft', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    vi.mocked(call).mockResolvedValue('/home/u/Dracula.css')
  })

  it('writes the serialised draft through theme_export_file and returns the dialog path', async () => {
    const draft = createDraft(dracula)
    draft.name = 'Mine'
    expect(await exportDraft(draft)).toBe('/home/u/Dracula.css')
    expect(call).toHaveBeenCalledWith('theme_export_file', { text: draftText(draft), fileName: 'Mine' })
  })

  it('exports text that re-imports without errors and equals the draft', async () => {
    const draft = createDraft(dracula)
    draft.name = 'Mine'
    await exportDraft(draft)
    const [, args] = vi.mocked(call).mock.calls[0] as [string, { text: string }]
    const result = validateTheme(args.text, 'Mine.css')
    expect(result.errors).toEqual([])
    expect(result.theme).toMatchObject({ name: draft.name, mode: draft.mode, tokens: draft.tokens })
  })

  it('returns null when the dialog is closed', async () => {
    vi.mocked(call).mockResolvedValue(null)
    expect(await exportDraft(createDraft(dracula))).toBeNull()
  })

  it('refuses a draft with errors before any command runs', async () => {
    const draft = createDraft(dracula)
    draft.tokens['--background'] = 'not a colour'
    await expect(exportDraft(draft)).rejects.toThrow()
    expect(call).not.toHaveBeenCalled()
  })
})
