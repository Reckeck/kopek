import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { MAX_ATTACHMENT_BYTES, readPendingFile, useAttachments } from '@/features/attachment-edit'
import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'

const MEGABYTE = 1024 * 1024

/**
 * The pages of a rent contract: the files attached to the rent item (owner `utility_item`), any number of images or
 * PDFs. Adding goes one by one so a failed page does not lose the others; the list, open, save and delete are the
 * attachments' own.
 */
export function useContractPages(itemId: MaybeRefOrGetter<string | undefined>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const owner = computed<EntityRef>(() => ({ kind: 'utility_item', id: toValue(itemId) ?? '' }))
  const store = useAttachments(owner, () => Boolean(toValue(itemId)))
  const pages = computed(() => (store.list.data.value ?? []).filter((item) => item.kind === 'file'))

  const add = useMutation({
    mutationFn: async (files: File[]) => {
      let added = 0
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          notify.error(
            null,
            t('attachments.notAttached', {
              why: t('attachments.tooLarge', {
                size: `${Math.ceil(file.size / MEGABYTE)} ${t('attachments.mb')}`,
                max: `${MAX_ATTACHMENT_BYTES / MEGABYTE} ${t('attachments.mb')}`,
              }),
            }),
          )
          continue
        }
        const picked = await readPendingFile(file)
        if (picked.kind !== 'file') continue
        await call<Attachment>('add_attachment_file', {
          input: { owner: owner.value, name: picked.name, mime: picked.mime, data_base64: picked.dataBase64 },
        })
        added += 1
      }
      return added
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attachments'] }),
    meta: {
      success: (count) => t('rentContract.pagesAdded', { count: count as number }),
      error: 'attachments.addFailed',
    },
  })

  return { pages, loading: store.list.isLoading, add, remove: store.remove, open: store.open, saveAs: store.saveAs }
}
