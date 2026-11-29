import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { useWorkflowActions } from '@/features/workflow-manage'
import { useGoalDelete } from '@/features/goal-delete'
import { call } from '@/shared/api/ipc'
import { entityDeleteRequest } from '@/shared/lib/entity-delete'
import { PLANNING_KEYS } from '@/shared/lib/planning'

/**
 * The question and the delete behind the «Удалить» of a card or a row's menu (goal, reminder, alert, workflow,
 * automation): the dialog stays until the core answers, a failure leaves it open with the toast.
 */
export function useEntityDelete() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const goal = useGoalDelete()
  const workflow = useWorkflowActions().remove
  const refresh = () => {
    for (const queryKey of [...PLANNING_KEYS, ['entity-card']]) void queryClient.invalidateQueries({ queryKey })
  }
  const reminder = useMutation({
    mutationFn: (id: string) => call('delete_reminder', { id }),
    onSuccess: refresh,
    meta: { error: 'reminder.deleteFailed', success: 'reminder.deleted' },
  })
  const alert = useMutation({
    mutationFn: (id: string) => call('delete_price_alert', { id }),
    onSuccess: refresh,
    meta: { error: 'alert.deleteFailed', success: 'alert.deleted' },
  })

  const open = computed({
    get: () => entityDeleteRequest.value !== null,
    set: (value: boolean) => {
      if (!value) entityDeleteRequest.value = null
    },
  })
  const request = computed(() => entityDeleteRequest.value)
  const mutations = { goal, reminder, alert, workflow, automation: workflow }
  const pending = computed(() => Object.values(mutations).some((mutation) => mutation.isPending.value))

  function confirm() {
    const asked = entityDeleteRequest.value
    if (!asked) return
    const kind = asked.target.kind as keyof typeof mutations
    mutations[kind]?.mutate(asked.target.id, { onSuccess: () => (open.value = false) })
  }
  const description = computed(() => (request.value ? t(`entityDelete.${request.value.target.kind}`) : ''))
  return { open, request, pending, confirm, description }
}
