import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

export interface ContactSave {
  draft: ContactDraft
  /** The contact being edited and what it was when the form opened; none for a new one. */
  id?: string
  base?: ContactDraft
}

/**
 * «Сохранить» of the contact editor (board 848944): a new contact, or the edit of one (only the fields changed against
 * `base` land, so a change made elsewhere meanwhile is kept). «Отменить» deletes the new contact or puts the old fields
 * back.
 */
export function useContactSave(onSaved: (contact: Contact) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const sync = () => void queryClient.invalidateQueries({ queryKey: ['contacts'] })
  return useMutation({
    mutationFn: (save: ContactSave) =>
      save.id
        ? call<Contact>('update_contact', { input: { id: save.id, contact: save.draft, base: save.base } })
        : call<Contact>('create_contact', { input: save.draft }),
    onSuccess: (contact) => {
      sync()
      onSaved(contact)
    },
    meta: {
      error: 'form.saveFailed',
      success: (data, vars) =>
        t((vars as ContactSave).id ? 'contactEditor.updated' : 'contactEditor.created', {
          name: (data as Contact).name,
        }),
      undo: async (data, vars) => {
        const save = vars as ContactSave
        if (save.id && save.base) await call('update_contact', { input: { id: save.id, contact: save.base } })
        else await call('delete_contact', { id: (data as Contact).id })
        sync()
      },
    },
  })
}
