/** The mock journal's lines (`commands-agents.ts`): an agent's seeded lines and the line an owner's answer leaves. */

/** One agent's lines: one change, folded reads, one refused write; a later agent's an hour earlier. */
export function agentJournal(agent: AgentView, index: number): AgentJournalEntryView[] {
  const hour = String(10 - index).padStart(2, '0')
  const at = (minute: string, second = '00') => `2026-12-13T${hour}:${minute}:${second}+00:00`
  const line = {
    agent_id: agent.id,
    agent_name: agent.name,
    added: 0,
    changed: 0,
    removed: 0,
    undone: false,
    change_id: null,
  }
  return [
    {
      ...line,
      kind: 'refused',
      at: at('05'),
      last_at: at('05'),
      count: 1,
      command: 'delete_contact',
      area: 'Contacts',
      also_reads: [],
      result: 'AGENT_FORBIDDEN',
    },
    {
      ...line,
      kind: 'read',
      at: at('02'),
      last_at: at('02', '40'),
      count: 4,
      command: 'list_transactions',
      area: 'Operations',
      also_reads: ['Accounts'],
      result: 'ok',
    },
    {
      ...line,
      kind: 'change',
      at: at('00'),
      last_at: at('00'),
      count: 1,
      command: 'update_contact',
      area: 'Contacts',
      also_reads: [],
      changed: 1,
      result: 'applied',
      change_id: `change-${agent.id}`,
    },
  ]
}

/** The journal line an answer leaves: the change applied, or refused by the owner. */
export function answerLine(request: AgentApprovalRequest, allow: boolean): AgentJournalEntryView {
  const now = new Date().toISOString()
  return {
    kind: allow ? 'change' : 'refused',
    at: now,
    last_at: now,
    count: 1,
    agent_id: request.agent_id,
    agent_name: request.agent_name,
    command: request.command,
    area: request.area,
    also_reads: [],
    added: allow ? request.added : 0,
    changed: allow ? request.changed : 0,
    removed: allow ? request.removed : 0,
    result: allow ? 'applied' : 'AGENT_REFUSED',
    undone: false,
    change_id: allow ? `change-${request.id}` : null,
  }
}
