import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

import { contactDraft } from '../lib/contact-draft'

/** A group action over «Контакты» (Q31): every contact of `from` goes to `to` (`''` = «Без группы»). */
export interface ContactGroupMove {
  contacts: Contact[]
  from: string
  to: string
  /** Which message the toast says: a rename, a move to another group, or an ungroup. */
  action: 'rename' | 'move' | 'ungroup'
}

/** One contact's group set to `group`, only that field changed against what the list showed. */
async function regroup(contact: Contact, group: string) {
  const base = contactDraft(contact)
  await call('update_contact', { input: { id: contact.id, contact: { ...base, group }, base } })
}

/**
 * «Переименовать», «Перенести всех» and «Разгруппировать» of a group header: the contacts' `group` changes one by
 * one; «Отменить» puts each back.
 */
export function useContactGroupEdit(onDone: () => void = () => {}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const sync = () => void queryClient.invalidateQueries({ queryKey: ['contacts'] })
  return useMutation({
    mutationFn: async (move: ContactGroupMove) => {
      for (const contact of move.contacts) await regroup(contact, move.to)
      return move
    },
    onSuccess: () => {
      sync()
      onDone()
    },
    onError: sync,
    meta: {
      error: 'form.saveFailed',
      success: (_data, vars) => {
        const move = vars as ContactGroupMove
        return t(`contactsGroups.done.${move.action}`, { from: move.from, to: move.to, count: move.contacts.length })
      },
      undo: async (_data, vars) => {
        const move = vars as ContactGroupMove
        for (const contact of move.contacts) await regroup({ ...contact, group: move.to }, contact.group)
        sync()
      },
    },
  })
}
