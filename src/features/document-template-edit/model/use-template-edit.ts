import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { TEMPLATES_KEY } from '@/entities/document'
import { call } from '@/shared/api/ipc'
import { textOf } from '@/shared/lib/notify'

function useRefresh() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: TEMPLATES_KEY })
}

/** «Свой шаблон»: a copy of a country pack's template the user then edits (ADR 08 §2). */
export function useDuplicateTemplate(onDone: (template: DocumentTemplate) => void) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (args: { pack: string; kind: DocumentKind; name: string }) =>
      call<DocumentTemplate>('duplicate_pack_template', args),
    onSuccess: onDone,
    onSettled: refresh,
    meta: { success: 'docTemplates.created', error: 'docTemplates.saveFailed' },
  })
}

/** «Сохранить версию»: a new version; the documents issued earlier keep the one they were printed with. */
export function useSaveTemplateVersion() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (args: { id: string; blocks: TemplateBlock[] }) =>
      call<DocumentTemplate>('save_template_version', args),
    onSettled: refresh,
    meta: {
      success: (data: unknown) => ({
        text: textOf('docTemplates.saved'),
        description: `v${(data as DocumentTemplate).versions.at(-1)?.version ?? 1}`,
      }),
      error: 'docTemplates.saveFailed',
    },
  })
}

/** «Вернуть как в шаблоне страны» for one block: saved as a new version too. */
export function useResetTemplateBlock() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (args: { id: string; block: BlockKind }) => call<DocumentTemplate>('reset_template_block', args),
    onSettled: refresh,
    meta: { success: 'docTemplates.blockReset', error: 'docTemplates.saveFailed' },
  })
}
