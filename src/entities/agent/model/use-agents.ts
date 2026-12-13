import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** Query keys of the owner's agent screens (spec vault-cli): the list with the switch and the window, the journal. */
export const AGENT_KEYS = {
  list: ['agents'] as const,
  journal: ['agent-journal'] as const,
  approvals: ['agent-approvals'] as const,
}

/**
 * Settings › Security › «Агенты»: the switch, this device's agents (revoked ones too) and the pairing window.
 * `poll` re-reads every second while the pairing dialog waits for the agent's code (there is no event for it).
 */
export function useAgents(poll: MaybeRefOrGetter<boolean> = false) {
  return useQuery({
    queryKey: AGENT_KEYS.list,
    queryFn: () => call<AgentsView>('list_agents'),
    refetchInterval: () => (toValue(poll) ? 1000 : false),
  })
}

/** The journal of every agent, newest first; `agentId` keeps one agent's lines. */
export function useAgentJournal(agentId: MaybeRefOrGetter<string | null>) {
  const query = useQuery({
    queryKey: AGENT_KEYS.journal,
    queryFn: () => call<AgentJournalEntryView[]>('get_agent_journal'),
    placeholderData: keepPreviousData,
  })
  const lines = computed(() => {
    const id = toValue(agentId)
    const all = query.data.value ?? []
    return id ? all.filter((line) => line.agent_id === id) : all
  })
  return { query, lines }
}
