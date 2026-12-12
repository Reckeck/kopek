/**
 * Commands: the owner's agent settings (`commands::agents` in Rust). A pair request arrives from a scripted agent
 * «Помощник» a moment after «Подключить агента» opens; its code is fixed. Invented data only.
 */

import { emitMock } from '../mock-bus'
import { resolve } from './core'
import type { MockCommands } from './core'

const WINDOW_MS = 120_000
const AGENT_CODE = '314159'
const CODE_ATTEMPTS = 3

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
let attemptsLeft = CODE_ATTEMPTS
let requestWaiting = false
let approvals: AgentApprovalRequest[] = []

function windowOpen(): boolean {
  return windowUntil !== null && Date.now() < windowUntil
}

function pairingView(): AgentPairingView | null {
  if (!windowOpen() || windowUntil === null) return null
  return {
    expires_in_secs: Math.max(0, Math.round((windowUntil - Date.now()) / 1000)),
    request: requestWaiting ? { name: 'Помощник', code: AGENT_CODE } : null,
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
  attemptsLeft = CODE_ATTEMPTS
  requestWaiting = false
  approvals = []
}

/** An agent's change waiting for «Разрешить», as the backend would put it up (tests, the dialog in `pnpm dev`). */
export function addMockAgentApproval(request: AgentApprovalRequest) {
  approvals = [...approvals.filter((waiting) => waiting.agent_id !== request.agent_id), request]
}

/** The journal of the first paired agent (E11): one change, folded reads, one refused write. Invented data only. */
function journal(): AgentJournalEntryView[] {
  const agent = agents[0]
  if (!agent) return []
  const line = { agent_id: agent.id, agent_name: agent.name, added: 0, changed: 0, removed: 0, undone: false }
  return [
    {
      ...line,
      kind: 'refused',
      at: '2026-12-13T10:05:00+00:00',
      last_at: '2026-12-13T10:05:00+00:00',
      count: 1,
      command: 'delete_contact',
      area: 'Contacts',
      also_reads: [],
      result: 'AGENT_FORBIDDEN',
    },
    {
      ...line,
      kind: 'read',
      at: '2026-12-13T10:02:00+00:00',
      last_at: '2026-12-13T10:02:40+00:00',
      count: 4,
      command: 'list_transactions',
      area: 'Operations',
      also_reads: ['Accounts'],
      result: 'ok',
    },
    {
      ...line,
      kind: 'change',
      at: '2026-12-13T10:00:00+00:00',
      last_at: '2026-12-13T10:00:00+00:00',
      count: 1,
      command: 'update_contact',
      area: 'Contacts',
      also_reads: [],
      changed: 1,
      result: 'applied',
    },
  ]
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
    attemptsLeft = CODE_ATTEMPTS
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
      attemptsLeft -= 1
      const left = attemptsLeft
      if (left === 0) {
        requestWaiting = false
        attemptsLeft = CODE_ATTEMPTS
      }
      return Promise.reject(`AGENT_PAIRING_CODE: the code does not match; ${left} attempts left`)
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
  list_agent_approvals: () => resolve<AgentApprovalRequest[]>([...approvals]),
  answer_agent_approval: ({ body }) => {
    const input = body as AnswerAgentApprovalInput
    if (!approvals.some((waiting) => waiting.id === input.id)) {
      return Promise.reject('NOT_FOUND: the request is no longer waiting')
    }
    approvals = approvals.filter((waiting) => waiting.id !== input.id)
    emitMock('agent-approval-closed', {
      id: input.id,
      outcome: input.allow ? 'allowed' : 'refused',
    } satisfies AgentApprovalClosedPayload)
    return resolve(null)
  },
}
