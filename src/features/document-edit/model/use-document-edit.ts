import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { DOCUMENTS_KEY } from '@/entities/document'
import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of [DOCUMENTS_KEY, ['document-sheet'], ['document-check'], ...PLANNING_KEYS])
      void queryClient.invalidateQueries({ queryKey })
  }
}

/** A new draft (T145); the undo deletes it. */
export function useCreateDocument(onDone: (doc: BusinessDocument) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: DocumentDraftInput) => call<BusinessDocument>('create_document', { input }),
    onSuccess: onDone,
    onSettled: refresh,
    meta: {
      success: 'documents.created',
      error: 'documents.saveFailed',
      undo: (data: unknown) => call('delete_document', { id: (data as BusinessDocument).id }),
    },
  })
}

/** Save the draft's fields. */
export function useUpdateDocument() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (args: { id: string; input: DocumentDraftInput }) => call<BusinessDocument>('update_document', args),
    onSettled: refresh,
    meta: { success: 'documents.saved', error: 'documents.saveFailed' },
  })
}

/** «Выставить»: the number and the frozen requisites; cannot be undone (cancel issues a new one). */
export function useIssueDocument() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (args: { id: string; series: string }) => call<BusinessDocument>('issue_document', args),
    onSettled: refresh,
    meta: { success: 'documents.issued', error: 'documents.issueFailed' },
  })
}

/** «Отменить документ»: its number stays taken. */
export function useCancelDocument() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => call<BusinessDocument>('cancel_document', { id }),
    onSettled: refresh,
    meta: { success: 'documents.cancelled', error: 'documents.cancelFailed' },
  })
}
