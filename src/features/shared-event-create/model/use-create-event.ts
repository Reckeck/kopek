import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

/** «Создать» of «Новое событие» (`create_shared_event`); «Отменить» deletes the event again. */
export function useCreateEvent(onCreated: (view: SharedEventView) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['shared-events'] })
  return useMutation({
    mutationFn: (draft: SharedEventDraft) => call<SharedEventView>('create_shared_event', { input: draft }),
    onSuccess: (view) => {
      void refresh()
      onCreated(view)
    },
    meta: {
      error: 'eventScreen.new.failed',
      success: (_data, vars) => t('eventScreen.new.done', { title: (vars as SharedEventDraft).title }),
      undo: async (data) => {
        await call('delete_shared_event', { id: (data as SharedEventView).event.id })
        await refresh()
      },
    },
  })
}
