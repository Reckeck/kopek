import { computed, onScopeDispose, ref, type Ref, watch } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { AGENT_KEYS, useAgents } from '@/entities/agent'
import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'

const TICK_MS = 1000

/**
 * «Подключить агента» while its dialog is open: opens the two-minute window, polls the list for the agent's request
 * (the backend has no event for a pair request), counts down from the backend's own seconds, confirms the code the
 * agent sent, refuses just this request («Отклонить запрос»: the window stays open for the next one, so a squatter
 * cannot block pairing) or cancels. Closing the dialog cancels a window still open.
 */
export function useAgentPairing(open: Ref<boolean>, onPaired: (agent: AgentView) => void) {
  const queryClient = useQueryClient()
  const agents = useAgents(open)
  const deadline = ref<number | null>(null)
  const now = ref(Date.now())
  const timer = window.setInterval(() => {
    now.value = Date.now()
  }, TICK_MS)
  onScopeDispose(() => window.clearInterval(timer))

  const pairing = computed(() => (deadline.value === null ? null : (agents.data.value?.pairing ?? null)))
  const request = computed(() => pairing.value?.request ?? null)
  const secondsLeft = computed(() =>
    deadline.value === null ? 0 : Math.max(0, Math.ceil((deadline.value - now.value) / TICK_MS)),
  )
  const expired = computed(() => deadline.value !== null && secondsLeft.value === 0)
  const countdown = computed(
    () => `${Math.floor(secondsLeft.value / 60)}:${String(secondsLeft.value % 60).padStart(2, '0')}`,
  )

  const start = useMutation({
    mutationFn: () => call<AgentPairingView>('start_agent_pairing'),
    onSuccess: (view) => {
      deadline.value = Date.now() + view.expires_in_secs * 1000
      queryClient.setQueryData<AgentsView>(AGENT_KEYS.list, (old) => (old ? { ...old, pairing: view } : old))
      void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list })
    },
    onError: (err) => {
      notify.error(err, 'agents.pair.startFailed')
      open.value = false
    },
    meta: { silent: 'the dialog shows the open window; a refusal closes it with its own toast' },
  })

  const confirm = useMutation({
    mutationFn: (code: string) => call<AgentView>('confirm_agent_pairing', { code }),
    onSuccess: (agent) => {
      deadline.value = null
      void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list })
      open.value = false
      onPaired(agent)
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list }),
    meta: { success: 'agents.pair.done', error: 'agents.pair.failed' },
  })

  const reject = useMutation({
    mutationFn: (code: string) => call<null>('reject_agent_pairing', { code }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list }),
    meta: { success: 'agents.pair.rejected', error: 'agents.pair.rejectFailed' },
  })

  const cancel = useMutation({
    mutationFn: () => call<null>('cancel_agent_pairing'),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list }),
    meta: { silent: 'closing the dialog is the answer; nothing to report' },
  })

  watch(
    open,
    (isOpen, wasOpen) => {
      if (isOpen) {
        deadline.value = null
        start.mutate()
      } else if (wasOpen && deadline.value !== null) {
        deadline.value = null
        cancel.mutate()
      }
    },
    { immediate: true },
  )

  return { pairing, request, expired, countdown, start, confirm, reject }
}
