import { ref } from 'vue'

import { useAgentActions } from '@/features/agent-access'

import { undoNeedsConfirm } from '../lib/journal-line'

/**
 * «Отменить» in the journal: a single changed or added record is undone at once; a deletion or a change of more
 * records waits for the shared confirmation first. `pending` is the change being undone (its button spins).
 */
export function useJournalUndo() {
  const actions = useAgentActions()
  const asking = ref<AgentJournalEntryView | null>(null)
  const confirmOpen = ref(false)
  const pending = ref<string | null>(null)

  function run(changeId: string) {
    pending.value = changeId
    actions.undoChange.mutate(changeId, {
      onSettled: () => {
        pending.value = null
        confirmOpen.value = false
      },
    })
  }

  function start(line: AgentJournalEntryView) {
    if (!line.change_id || pending.value) return
    if (!undoNeedsConfirm(line)) return run(line.change_id)
    asking.value = line
    confirmOpen.value = true
  }

  function confirm() {
    if (asking.value?.change_id) run(asking.value.change_id)
  }

  return { asking, confirmOpen, pending, start, confirm }
}
