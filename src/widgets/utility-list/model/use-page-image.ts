import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The mime types the core's `preview_attachment` draws; a PDF page is shown as a file card instead. */
export const isImagePage = (item: Attachment): boolean =>
  ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes((item.mime ?? '').toLowerCase())

/** An image page as a `data:` URL, read once (a file never changes under its id). */
export function usePageImage(item: MaybeRefOrGetter<Attachment | undefined>) {
  const query = useQuery({
    // no placeholder: another page's image
    queryKey: computed(() => ['attachment-image', toValue(item)?.id]),
    queryFn: () => call<AttachmentPreview>('preview_attachment', { input: { id: toValue(item)?.id } }),
    enabled: computed(() => {
      const page = toValue(item)
      return Boolean(page) && isImagePage(page as Attachment)
    }),
    staleTime: Number.POSITIVE_INFINITY,
  })
  return computed(() =>
    query.data.value ? `data:${query.data.value.mime};base64,${query.data.value.data_base64}` : null,
  )
}
