import { computed, onScopeDispose, ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { AGENT_KEYS } from '@/entities/agent'
import { call, parseError } from '@/shared/api/ipc'
import { useBackendEvent } from '@/shared/api/use-backend-event'
import { notify } from '@/shared/lib/notify'

import { dequeue, enqueue, NOTICED_OUTCOMES, type QueuedApproval, secondsLeft } from '../lib/queue'

const TICK_MS = 1000

/**
 * Agents' changes waiting for «Разрешить» (spec vault-cli E7), one at a time: the requests that arrive while the vault
 * is open, and those that waited before the shell mounted (`list_agent_approvals`). A request leaves on
 * `agent-approval-closed`; a time-out, a hang-up or a change that came out different says so in a toast.
 */
export function useApprovalQueue() {
  const queryClient = useQueryClient()
  const queue = ref<QueuedApproval[]>([])
  /** Answered here: hidden at once, before the backend's «closed» arrives. */
  const answered = ref<ReadonlySet<string>>(new Set())
  const now = ref(Date.now())
  const timer = window.setInterval(() => {
    now.value = Date.now()
  }, TICK_MS)
  onScopeDispose(() => window.clearInterval(timer))

  const add = (requests: readonly AgentApprovalRequest[]) => {
    queue.value = enqueue(queue.value, requests, Date.now())
  }

  useBackendEvent<AgentApprovalRequest>('agent-approval-requested', (request) => add([request]))
  useBackendEvent<AgentApprovalClosedPayload>('agent-approval-closed', (closed) => {
    const known = queue.value.find((item) => item.request.id === closed.id)
    queue.value = dequeue(queue.value, closed.id)
    if (answered.value.has(closed.id)) answered.value = new Set([...answered.value].filter((id) => id !== closed.id))
    if (known && NOTICED_OUTCOMES.has(closed.outcome)) {
      notify.warning(`agents.approval.closed.${closed.outcome}`, { description: known.request.agent_name })
    }
    void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.journal })
  })
  void call<AgentApprovalRequest[]>('list_agent_approvals')
    .then(add)
    .catch(() => {})

  const current = computed(() => queue.value.find((item) => !answered.value.has(item.request.id)) ?? null)
  const waiting = computed(() => queue.value.filter((item) => !answered.value.has(item.request.id)).length)
  const left = computed(() => (current.value ? secondsLeft(current.value, now.value) : 0))

  const answer = useMutation({
    mutationFn: (input: AnswerAgentApprovalInput) => call<null>('answer_agent_approval', { input }),
    onMutate: (input) => {
      answered.value = new Set([...answered.value, input.id])
    },
    onError: (err, input) => {
      if (parseError(err).code === 'NOT_FOUND') queue.value = dequeue(queue.value, input.id)
      else answered.value = new Set([...answered.value].filter((id) => id !== input.id))
    },
    meta: {
      success: (_data: unknown, input: unknown) =>
        (input as AnswerAgentApprovalInput).allow ? 'agents.approval.allowed' : 'agents.approval.refused',
      error: 'agents.approval.failed',
    },
  })

  return { current, waiting, left, answer }
}
