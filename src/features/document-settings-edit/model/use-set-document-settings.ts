import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { DOCUMENT_SETTINGS_KEY, DOCUMENTS_KEY } from '@/entities/document'
import { call } from '@/shared/api/ipc'

/** Saves numbering and signing (T148); the undo puts the previous settings back. */
export function useSetDocumentSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (settings: DocumentSettings) => {
      const previous = queryClient.getQueryData<DocumentSettings>(DOCUMENT_SETTINGS_KEY)
      const saved = await call<DocumentSettings>('set_document_settings', { settings })
      return { saved, previous }
    },
    onSettled: () => {
      for (const queryKey of [DOCUMENT_SETTINGS_KEY, DOCUMENTS_KEY, ['document-sheet']])
        void queryClient.invalidateQueries({ queryKey })
    },
    meta: {
      success: 'documentSettings.saved',
      error: 'documentSettings.saveFailed',
      undo: async (data: unknown) => {
        const { previous } = data as { previous?: DocumentSettings }
        if (previous) await call('set_document_settings', { settings: previous })
        await queryClient.invalidateQueries({ queryKey: DOCUMENT_SETTINGS_KEY })
      },
    },
  })
}
