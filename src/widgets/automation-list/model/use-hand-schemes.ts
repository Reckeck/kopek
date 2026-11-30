import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { isRuleGraph } from '@/shared/lib/rule-graph'
import { call } from '@/shared/api/ipc'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

/**
 * The ids of the hand-built node schemes (a graph the rule builder cannot hold): their rows wear «схема» (Q33) and go
 * to «Продвинутые» (Q116); `null` until the schemes are read, so no row jumps groups once they are (rule 17).
 */
export function useHandSchemes() {
  const workflows = useQuery({
    queryKey: [...WORKFLOW_KEYS.list],
    queryFn: () => call<Workflow[]>('list_workflows'),
    placeholderData: keepPreviousData,
  })
  return computed<ReadonlySet<string> | null>(() =>
    workflows.isPending.value
      ? null
      : new Set(
          (workflows.data.value ?? [])
            .filter((flow) => !flow.automation && !isRuleGraph(flow.graph))
            .map((flow) => flow.id),
        ),
  )
}
