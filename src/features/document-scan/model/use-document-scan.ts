import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { type MaybeRefOrGetter, toValue } from 'vue'

import { call } from '@/shared/api/ipc'

const MAX_BYTES = 25 * 1024 * 1024
const ownerOf = (id: string): EntityRef => ({ kind: 'document', id })

async function base64Of(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(binary)
}

/** The files of a document: the signed scan, the PDF that was sent (ADR 08 §4: sealed next to the vault). */
export const useDocumentFiles = (id: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: ['attachments', 'document', id],
    queryFn: () => call<Attachment[]>('list_attachments', { input: { owner: ownerOf(toValue(id)) } }),
    placeholderData: keepPreviousData,
  })

/** «Загрузить подписанный скан»: the file is sealed as the document's attachment; the undo removes it. */
export function useAddDocumentScan(id: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) throw new Error('the file is larger than 25 MB')
      return call<Attachment>('add_attachment_file', {
        input: {
          owner: ownerOf(toValue(id)),
          name: file.name,
          mime: file.type || null,
          data_base64: await base64Of(file),
        },
      })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['attachments'] }),
    meta: {
      success: 'documents.scanAdded',
      error: 'documents.scanFailed',
      undo: (data: unknown) => call('remove_attachment', { input: { id: (data as Attachment).id } }),
    },
  })
}
