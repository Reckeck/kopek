import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'

/**
 * One owner's files and links and what is done to an existing one: open, save a copy, rename, delete (with undo). Files
 * and links go to the platform commands by the attachment's id only, never by a path. Each change also refreshes the
 * operations: their paperclips, the `With files` filter and the text search read the attachments too.
 */
export function useAttachments(owner: MaybeRefOrGetter<EntityRef>, enabled: MaybeRefOrGetter<boolean> = true) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const list = useQuery({
    // no placeholder: another owner's files
    queryKey: computed(() => ['attachments', toValue(owner).kind, toValue(owner).id]),
    queryFn: () => call<Attachment[]>('list_attachments', { input: { owner: toValue(owner) } }),
    enabled: computed(() => toValue(enabled)),
  })

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['attachments'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    ])

  const remove = useMutation({
    mutationFn: (item: Attachment) => call<Attachment>('remove_attachment', { input: { id: item.id } }),
    onSuccess: refresh,
    meta: {
      success: (data) => t('attachments.removed', { title: (data as Attachment).title }),
      error: 'attachments.removeFailed',
      undo: (data) => call('restore_attachment', { input: { id: (data as Attachment).id } }).then(refresh),
    },
  })

  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      call<Attachment>('rename_attachment', { input: { id, title } }),
    onSuccess: refresh,
    meta: { success: 'attachments.renamed', error: 'attachments.renameFailed' },
  })

  const saveAs = useMutation({
    mutationFn: (item: Attachment) => call<string | null>('save_attachment_as', { input: { id: item.id } }),
    meta: {
      // An empty text: the dialog was closed, nothing to say.
      success: (data) => (data ? t('attachments.saved', { path: data as string }) : ''),
      error: 'attachments.saveFailed',
    },
  })

  /** Opening changes nothing, so it is a call, not a mutation; a failure still says why. */
  async function open(item: Attachment) {
    try {
      await call('open_attachment', { input: { id: item.id } })
    } catch (err) {
      notify.error(err, 'attachments.openFailed')
    }
  }

  return { list, remove, rename, saveAs, open }
}
