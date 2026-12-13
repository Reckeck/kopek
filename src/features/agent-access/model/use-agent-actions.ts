import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { AGENT_KEYS } from '@/entities/agent'
import { call } from '@/shared/api/ipc'

/** The owner's changes to agent access (Settings › Security › «Агенты»); each re-reads the list and the journal. */
export function useAgentActions() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.list })
    void queryClient.invalidateQueries({ queryKey: AGENT_KEYS.journal })
  }

  const setAccess = useMutation({
    mutationFn: (enabled: boolean) => call<null>('set_agent_access', { enabled }),
    onSettled: refresh,
    meta: {
      success: (_data: unknown, enabled: unknown) => (enabled ? 'agents.access.on' : 'agents.access.off'),
      error: 'agents.access.failed',
    },
  })

  const setRights = useMutation({
    mutationFn: (input: SetAgentRightsInput) => call<AgentView>('set_agent_rights', { input }),
    onSettled: refresh,
    meta: { success: 'agents.rights.saved', error: 'agents.rights.failed' },
  })

  const setAsk = useMutation({
    mutationFn: (input: SetAgentAskInput) => call<AgentView>('set_agent_ask_every_change', { input }),
    onSettled: refresh,
    meta: {
      success: (_data: unknown, input: unknown) =>
        (input as SetAgentAskInput).ask_every_change ? 'agents.ask.on' : 'agents.ask.off',
      error: 'agents.ask.failed',
    },
  })

  const rename = useMutation({
    mutationFn: (input: RenameAgentInput) => call<AgentView>('rename_agent', { input }),
    onSettled: refresh,
    meta: { success: 'agents.rename.saved', error: 'agents.rename.failed' },
  })

  const revoke = useMutation({
    mutationFn: (id: string) => call<AgentView>('revoke_agent', { id }),
    onSettled: refresh,
    meta: { success: 'agents.revoke.done', error: 'agents.revoke.failed' },
  })

  /**
   * «Отменить» on a journal line: the agent's change goes back. It has no undo of its own (an undo is not undone
   * again); records changed since stay as they are and the toast counts them.
   */
  const undoChange = useMutation({
    mutationFn: (changeId: string) => call<AgentUndoView>('undo_agent_change', { changeId }),
    onSettled: refresh,
    meta: {
      success: (data: unknown) => {
        const { left } = data as AgentUndoView
        return left > 0
          ? { text: t('agents.undo.done'), description: t('agents.undo.left', { count: left }) }
          : 'agents.undo.done'
      },
      error: 'agents.undo.failed',
    },
  })

  return { setAccess, setRights, setAsk, rename, revoke, undoChange }
}
