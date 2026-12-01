import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

import { useEventSync } from './use-shared-event'

interface MakeContact {
  eventId: string
  participantId: string
  name: string
}

/** «В контакты» of a guest (`make_shared_participant_contact`): the guest becomes a contact with their details. */
export function useMakeContact() {
  const { t } = useI18n()
  const sync = useEventSync()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, participantId }: MakeContact) =>
      call<Contact>('make_shared_participant_contact', { input: { event_id: eventId, participant_id: participantId } }),
    onSuccess: () => {
      sync()
      void queryClient.invalidateQueries({ queryKey: ['contacts'] })
    },
    meta: {
      error: 'eventScreen.people.contactFailed',
      success: (_data, vars) => t('eventScreen.people.contactDone', { name: (vars as MakeContact).name }),
    },
  })
}
