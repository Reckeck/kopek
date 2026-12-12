/**
 * Commands: the owner's agent settings (`commands::agents` in Rust). A pair request arrives from a scripted agent
 * «Помощник» a moment after «Подключить агента» opens; its code is fixed. Invented data only.
 */

import { emitMock } from '../mock-bus'
import { resolve } from './core'
import type { MockCommands } from './core'
import { agentJournal, answerLine } from './agents-journal-lines'

const WINDOW_MS = 120_000
const AGENT_CODE = '314159'
/** The scripted agent's process, as `SO_PEERCRED` and `/proc/<pid>/exe` would name it. */
const AGENT_PID = 48213
const AGENT_EXE = 'kopek-cli'

const NO_RIGHTS: AgentRights = {
  operations: 'none',
  accounts: 'none',
  planning: 'none',
  automations: 'none',
  contacts: 'none',
  documents: 'none',
  property: 'none',
  taxes: 'none',
  investments: 'none',
  crypto: 'none',
  reports: 'none',
  settings: 'none',
}

let enabled = false
let agents: AgentView[] = []
let windowUntil: number | null = null
let requestWaiting = false
let approvals: AgentApprovalRequest[] = []
/** Lines the mock adds as the owner answers (an allowed change, a refused one). */
let answeredLines: AgentJournalEntryView[] = []
/** The agents' changes the owner undid, by `change_id`, and the owner's own undo lines, newest first. */
let undoneChanges = new Set<string>()
let undoLines: AgentJournalEntryView[] = []
const approvalTimers = new Map<string, ReturnType<typeof setTimeout>>()
/** Never reset: a request id stays unique across resets, as the backend's are. */
let requestCount = 0

function windowOpen(): boolean {
  return windowUntil !== null && Date.now() < windowUntil
}

function pairingView(): AgentPairingView | null {
  if (!windowOpen() || windowUntil === null) return null
  return {
    expires_in_secs: Math.max(0, Math.round((windowUntil - Date.now()) / 1000)),
    request: requestWaiting ? { name: 'Помощник', code: AGENT_CODE, pid: AGENT_PID, exe: AGENT_EXE } : null,
  }
}

function update(id: unknown, change: (agent: AgentView) => AgentView): Promise<AgentView> {
  const found = agents.find((agent) => agent.id === id && agent.revoked_at === null)
  if (!found) return Promise.reject(`NOT_FOUND: agent ${String(id)}`)
  const changed = change(found)
  agents = agents.map((agent) => (agent.id === found.id ? changed : agent))
  return resolve(changed)
}

/** Back to the start (tests). */
export function resetMockAgents() {
  enabled = false
  agents = []
  windowUntil = null
  requestWaiting = false
  approvals = []
  answeredLines = []
  undoneChanges = new Set()
  undoLines = []
  for (const timer of approvalTimers.values()) clearTimeout(timer)
  approvalTimers.clear()
}

/** Two paired agents with some rights, as if paired earlier (screenshots, e2e). Invented data only. */
export function seedMockAgents() {
  enabled = true
  agents = [
    {
      id: 'agent-mock-seed-1',
      name: 'Помощник',
      created_at: '2026-12-01T09:00:00+00:00',
      last_seen: new Date(Date.now() - 5 * 60_000).toISOString(),
      rights: { ...NO_RIGHTS, operations: 'read_write', planning: 'read', reports: 'read', accounts: 'read' },
      ask_every_change: false,
      revoked_at: null,
    },
    {
      id: 'agent-mock-seed-2',
      name: 'Бухгалтер-бот',
      created_at: '2026-12-08T14:30:00+00:00',
      last_seen: null,
      rights: { ...NO_RIGHTS },
      ask_every_change: true,
      revoked_at: null,
    },
  ]
}

/**
 * A pretend agent asks to delete operations (`delete_transactions`): the request lands in the list and goes out as
 * `agent-approval-requested`, as the backend would put it up. Two minutes later it closes as `timeout`.
 */
export function requestMockAgentApproval(over: Partial<AgentApprovalRequest> = {}): AgentApprovalRequest {
  const agent = agents.find((one) => one.revoked_at === null)
  requestCount += 1
  const request: AgentApprovalRequest = {
    id: `approval-mock-${requestCount}`,
    agent_id: agent?.id ?? 'agent-mock-1',
    agent_name: agent?.name ?? 'Помощник',
    command: 'delete_transactions',
    area: 'operations',
    reason: 'delete',
    added: 0,
    changed: 0,
    removed: 14,
    records: Array.from({ length: 12 }, (_, index) => ({
      collection: 'transactions',
      id: `tx-mock-${index + 1}`,
      title: ['Кофейня «Утро»', 'Такси до офиса', 'Продукты на неделю', 'Аптека'][index % 4] ?? '',
      kind: 'removed',
    })),
    more: 2,
    expires_in_secs: 120,
    ...over,
  }
  addMockAgentApproval(request)
  return request
}

/** An agent's change waiting for «Разрешить», as the backend would put it up (tests, the dialog in `pnpm dev`). */
export function addMockAgentApproval(request: AgentApprovalRequest) {
  approvals = [...approvals.filter((waiting) => waiting.agent_id !== request.agent_id), request]
  emitMock('agent-approval-requested', request)
  approvalTimers.set(
    request.id,
    setTimeout(() => closeApproval(request.id, 'timeout'), request.expires_in_secs * 1000),
  )
}

function closeApproval(id: string, outcome: AgentApprovalOutcome) {
  clearTimeout(approvalTimers.get(id))
  approvalTimers.delete(id)
  approvals = approvals.filter((waiting) => waiting.id !== id)
  emitMock('agent-approval-closed', { id, outcome } satisfies AgentApprovalClosedPayload)
}

/** The journal of every paired agent (E11) and the owner's answers, newest first. Invented data only. */
function journal(): AgentJournalEntryView[] {
  return [...undoLines, ...answeredLines, ...agents.flatMap((agent, index) => agentJournal(agent, index))]
    .map((line) =>
      line.change_id !== null && undoneChanges.has(line.change_id) ? { ...line, undone: true, change_id: null } : line,
    )
    .sort((left, right) => right.last_at.localeCompare(left.last_at))
}

/** «Отменить» on a change line: once, by its `change_id`; the owner's undo goes into the journal. */
function undoChange(changeId: string): Promise<AgentUndoView> {
  if (undoneChanges.has(changeId)) return Promise.reject('AGENT_UNDO_ALREADY: the change is undone already')
  const target = journal().find((line) => line.change_id === changeId)
  if (!target) return Promise.reject('AGENT_UNDO_GONE: the change is no longer in the history')
  const restored = target.added + target.changed + target.removed
  undoneChanges.add(changeId)
  const now = new Date().toISOString()
  undoLines = [
    {
      ...target,
      at: now,
      last_at: now,
      agent_id: null,
      agent_name: null,
      command: 'undo',
      added: target.removed,
      removed: target.added,
      change_id: null,
    },
    ...undoLines,
  ]
  emitMock('agent-changed', {
    command: 'undo',
    area: target.area.toLowerCase(),
    changed: restored,
    added: 0,
    updated: restored,
    removed: 0,
  } satisfies AgentChangedPayload)
  return resolve<AgentUndoView>({ restored, left: 0 })
}

export const agentsCommands: MockCommands = {
  list_agents: () => resolve<AgentsView>({ enabled, agents, pairing: pairingView() }),
  set_agent_access: ({ args }) => {
    enabled = args?.enabled === true
    if (!enabled) windowUntil = null
    return resolve(null)
  },
  start_agent_pairing: () => {
    if (!enabled) return Promise.reject('AGENT_ACCESS_OFF: turn agent access on first')
    windowUntil = Date.now() + WINDOW_MS
    requestWaiting = true
    return resolve(pairingView())
  },
  cancel_agent_pairing: () => {
    windowUntil = null
    requestWaiting = false
    return resolve(null)
  },
  confirm_agent_pairing: ({ args }) => {
    if (!windowOpen()) return Promise.reject('AGENT_PAIRING_CLOSED: pairing is not open in the app')
    if (!requestWaiting) return Promise.reject('AGENT_PAIRING_NONE: no agent is waiting to be paired')
    if (String(args?.code ?? '').trim() !== AGENT_CODE) {
      return Promise.reject('AGENT_PAIRING_CHANGED: the waiting request changed; look again')
    }
    const agent: AgentView = {
      id: `agent-mock-${agents.length + 1}`,
      name: 'Помощник',
      created_at: new Date().toISOString(),
      last_seen: null,
      rights: { ...NO_RIGHTS },
      ask_every_change: false,
      revoked_at: null,
    }
    agents = [...agents, agent]
    windowUntil = null
    requestWaiting = false
    return resolve(agent)
  },
  reject_agent_pairing: ({ args }) => {
    if (!windowOpen()) return Promise.reject('AGENT_PAIRING_CLOSED: pairing is not open in the app')
    if (!requestWaiting) return Promise.reject('AGENT_PAIRING_NONE: no agent is waiting to be paired')
    if (String(args?.code ?? '').trim() !== AGENT_CODE) {
      return Promise.reject('AGENT_PAIRING_CHANGED: the waiting request changed; look again')
    }
    requestWaiting = false
    return resolve(null)
  },
  set_agent_rights: ({ body }) => {
    const input = body as SetAgentRightsInput
    return update(input.id, (agent) => ({ ...agent, rights: { ...input.rights } }))
  },
  set_agent_ask_every_change: ({ body }) => {
    const input = body as SetAgentAskInput
    return update(input.id, (agent) => ({ ...agent, ask_every_change: input.ask_every_change }))
  },
  rename_agent: ({ body }) => {
    const input = body as RenameAgentInput
    const name = input.name.trim()
    if (name.length === 0 || name.length > 64) return Promise.reject('INVALID_INPUT: agent name')
    return update(input.id, (agent) => ({ ...agent, name }))
  },
  revoke_agent: ({ args }) =>
    update(args?.id, (agent) => ({ ...agent, rights: { ...NO_RIGHTS }, revoked_at: new Date().toISOString() })),
  get_agent_journal: () => resolve<AgentJournalEntryView[]>(journal()),
  undo_agent_change: ({ args }) => undoChange(String(args?.changeId ?? '')),
  list_agent_approvals: () => resolve<AgentApprovalRequest[]>([...approvals]),
  answer_agent_approval: ({ body }) => {
    const input = body as AnswerAgentApprovalInput
    if (!approvals.some((waiting) => waiting.id === input.id)) {
      return Promise.reject('NOT_FOUND: the request is no longer waiting')
    }
    const request = approvals.find((waiting) => waiting.id === input.id)
    closeApproval(input.id, input.allow ? 'allowed' : 'refused')
    if (request) answeredLines = [answerLine(request, input.allow), ...answeredLines]
    return resolve(null)
  },
}
