import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { DOCUMENTS_KEY } from '@/entities/document'
import { call } from '@/shared/api/ipc'

/** «Сформировать акт»: a draft act of a paid invoice; the undo deletes the draft. */
export function useActFromInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call<BusinessDocument>('act_from_invoice', { id }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY }),
    meta: {
      success: 'documents.actMade',
      error: 'documents.actFailed',
      undo: (data: unknown) => call('delete_document', { id: (data as BusinessDocument).id }),
    },
  })
}
