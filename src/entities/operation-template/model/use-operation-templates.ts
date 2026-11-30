import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call, parseError } from '@/shared/api/ipc'
import { i18n } from '@/shared/config/i18n'

import { templateInputOf } from '../lib/template-input'

/** The `vault-synced` map refreshes this key for the collection `operation_templates` (spec redesign-b B13). */
export const OPERATION_TEMPLATES_KEY = ['operation-templates']

/** Every operation template, live and archived (`list_operation_templates`). */
export const useOperationTemplates = () =>
  useQuery({
    queryKey: OPERATION_TEMPLATES_KEY,
    queryFn: () => call<OperationTemplate[]>('list_operation_templates'),
    placeholderData: keepPreviousData,
  })

/** The core's own words of a refusal (a taken name, an automation that uses the template), for the line in the form. */
export const templateRefusal = (error: unknown) => (error ? parseError(error).message : null)

/** Create, change, archive and delete a template; each says its outcome, a delete can be undone. */
export function useTemplateMutations() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: OPERATION_TEMPLATES_KEY })
  const save = useMutation({
    mutationFn: ({ id, template }: { id: string | null; template: OperationTemplateInput }) =>
      id
        ? call<OperationTemplate>('update_operation_template', { input: { id, template } })
        : call<OperationTemplate>('create_operation_template', { input: template }),
    onSuccess: refresh,
    // The form shows the core's refusal under its fields (a taken name), so no toast for it.
    meta: { success: 'templates.saved', silent: 'the editor shows a refusal under its fields' },
  })
  const archive = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      call<OperationTemplate>('archive_operation_template', { id, archived }),
    onSuccess: refresh,
    meta: {
      success: (_data, variables) =>
        i18n.global.t((variables as { archived: boolean }).archived ? 'templates.archived' : 'templates.restored'),
      error: 'templates.archiveFailed',
      undo: async (_data, variables) => {
        const { id, archived } = variables as { id: string; archived: boolean }
        await call('archive_operation_template', { id, archived: !archived })
        await refresh()
      },
    },
  })
  const remove = useMutation({
    mutationFn: async (template: OperationTemplate) => {
      await call('delete_operation_template', { id: template.id })
      return template
    },
    onSuccess: refresh,
    // A delete refused while an automation uses the template is shown in the list with «В архив» (the core's words).
    meta: {
      success: 'templates.deleted',
      silent: 'a refusal is shown in the list with the archive offer',
      undo: async (data) => {
        await call('create_operation_template', { input: templateInputOf(data as OperationTemplate) })
        await refresh()
      },
    },
  })
  return { save, archive, remove }
}
