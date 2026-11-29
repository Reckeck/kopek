import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

/**
 * How many runs wait for the user's «да»: confirmations of schemes plus the operations they queued; `null` until both
 * answers are in, so the page can hold its list back instead of pushing it down when the banner arrives (rule 17).
 */
export function useWaiting() {
  const queue = useQuery({ queryKey: WORKFLOW_KEYS.queue, queryFn: () => call<QueuedActions[]>('list_workflow_queue') })
  const waits = useQuery({ queryKey: WORKFLOW_KEYS.waits, queryFn: () => call<WorkflowWait[]>('list_workflow_waits') })
  return computed(() =>
    queue.isPending.value || waits.isPending.value
      ? null
      : (waits.data.value ?? []).filter((wait) => wait.kind === 'confirm').length + (queue.data.value?.length ?? 0),
  )
}
