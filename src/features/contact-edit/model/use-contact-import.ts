import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { i18n } from '@/shared/config/i18n'

import { type ImportedContact, importedDraft } from '../lib/contact-import'

/**
 * Creates the imported contacts one by one (T149). A card the core refuses is skipped and counted; the undo deletes
 * every contact this import made.
 */
export function useContactImport(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (contacts: ImportedContact[]) => {
      const created: string[] = []
      let skipped = 0
      for (const contact of contacts) {
        try {
          created.push((await call<Contact>('create_contact', { input: importedDraft(contact) })).id)
        } catch {
          skipped++
        }
      }
      return { created, skipped }
    },
    onSuccess: onDone,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['contacts'] }),
    meta: {
      success: (data: unknown) => {
        const { created, skipped } = data as { created: string[]; skipped: number }
        return {
          text: i18n.global.t('contactImport.done', { count: created.length }),
          description: skipped ? i18n.global.t('contactImport.skipped', { count: skipped }) : undefined,
        }
      },
      error: 'contactImport.failed',
      undo: async (data: unknown) => {
        for (const id of (data as { created: string[] }).created) await call('delete_contact', { id })
        await queryClient.invalidateQueries({ queryKey: ['contacts'] })
      },
    },
  })
}
