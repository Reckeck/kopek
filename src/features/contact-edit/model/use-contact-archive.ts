import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

/**
 * «В архив» / «Вернуть из архива» of a contact: an archived contact leaves the lists and pickers but its operations
 * and debts stay (it cannot be deleted while operations use it). The toast offers «Отменить».
 */
export function useContactArchive(onDone: () => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const sync = () => void queryClient.invalidateQueries({ queryKey: ['contacts'] })
  const set = (id: string, archived: boolean) => call('archive_contact', { id, archived })
  return useMutation({
    mutationFn: (change: { contact: Contact; archived: boolean }) => set(change.contact.id, change.archived),
    onSuccess: () => {
      sync()
      onDone()
    },
    meta: {
      error: 'form.saveFailed',
      success: (_data, vars) => {
        const { contact, archived } = vars as { contact: Contact; archived: boolean }
        return t(archived ? 'contactEditor.archived' : 'contactEditor.unarchived', { name: contact.name })
      },
      undo: async (_data, vars) => {
        const { contact, archived } = vars as { contact: Contact; archived: boolean }
        await set(contact.id, !archived)
        sync()
      },
    },
  })
}
