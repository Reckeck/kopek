import { beforeEach, describe, expect, it } from 'vitest'

import { listenMock } from '../mock-bus'
import { addMockAgentApproval, agentsCommands, resetMockAgents, seedMockAgents } from './commands-agents'

const run = (cmd: string, body?: unknown, args?: Record<string, unknown>) =>
  agentsCommands[cmd]?.({ cmd, args, body: body as Record<string, unknown> | undefined })

describe('agents mock', () => {
  beforeEach(resetMockAgents)

  it('pairing needs access on, shows the request and stores the agent with no rights', async () => {
    await expect(run('start_agent_pairing')).rejects.toMatch(/^AGENT_ACCESS_OFF/)
    await run('set_agent_access', undefined, { enabled: true })
    const opened = (await run('start_agent_pairing')) as AgentPairingView
    expect(opened.request?.code).toMatch(/^\d{6}$/)
    const agent = (await run('confirm_agent_pairing', undefined, { code: opened.request?.code })) as AgentView
    expect(Object.values(agent.rights).every((level) => level === 'none')).toBe(true)
    const list = (await run('list_agents')) as AgentsView
    expect(list.agents).toHaveLength(1)
    expect(list.pairing).toBeNull()
  })

  it('the request names its process; a stale code confirms nothing; a refused request keeps the window open', async () => {
    await run('set_agent_access', undefined, { enabled: true })
    const opened = (await run('start_agent_pairing')) as AgentPairingView
    expect(opened.request?.pid).toBeGreaterThan(0)
    expect(opened.request?.exe).toBe('kopek-cli')
    for (let tries = 0; tries < 5; tries += 1) {
      await expect(run('confirm_agent_pairing', undefined, { code: '000000' })).rejects.toMatch(
        /^AGENT_PAIRING_CHANGED/,
      )
    }
    await run('reject_agent_pairing', undefined, { code: '314159' })
    const list = (await run('list_agents')) as AgentsView
    expect(list.pairing?.request).toBeNull()
    expect(list.pairing?.expires_in_secs).toBeGreaterThan(0)
    await expect(run('confirm_agent_pairing', undefined, { code: '314159' })).rejects.toMatch(/^AGENT_PAIRING_NONE/)
  })

  it('rights, rename and revoke change the agent', async () => {
    await run('set_agent_access', undefined, { enabled: true })
    await run('start_agent_pairing')
    const agent = (await run('confirm_agent_pairing', undefined, { code: '314159' })) as AgentView
    const rights = { ...agent.rights, reports: 'read' as AccessLevel }
    const updated = (await run('set_agent_rights', { id: agent.id, rights })) as AgentView
    expect(updated.rights.reports).toBe('read')
    expect(((await run('rename_agent', { id: agent.id, name: ' Аналитик ' })) as AgentView).name).toBe('Аналитик')
    const revoked = (await run('revoke_agent', undefined, { id: agent.id })) as AgentView
    expect(revoked.revoked_at).not.toBeNull()
    expect(revoked.rights.reports).toBe('none')
    await expect(run('set_agent_rights', { id: agent.id, rights })).rejects.toMatch(/^NOT_FOUND/)
  })

  it('the journal mixes changes, folded reads and refused calls, newest first', async () => {
    expect(await run('get_agent_journal')).toEqual([])
    await run('set_agent_access', undefined, { enabled: true })
    await run('start_agent_pairing')
    const agent = (await run('confirm_agent_pairing', undefined, { code: '314159' })) as AgentView
    const lines = (await run('get_agent_journal')) as AgentJournalEntryView[]
    expect(lines.map((line) => line.kind)).toEqual(['refused', 'read', 'change'])
    expect(lines.every((line) => line.agent_id === agent.id)).toBe(true)
    const [refused, read, change] = lines
    expect(refused?.result).toBe('AGENT_FORBIDDEN')
    expect(read?.result).toBe('ok')
    expect(read?.count).toBeGreaterThan(1)
    expect(read?.last_at > read?.at).toBe(true)
    expect(change?.count).toBe(1)
    expect(change?.last_at).toBe(change?.at)
    const times = lines.map((line) => line.last_at)
    expect([...times].sort().reverse()).toEqual(times)
  })

  it('a waiting change is listed until the owner answers it once', async () => {
    const request: AgentApprovalRequest = {
      id: 'request-1',
      agent_id: 'agent-mock-1',
      agent_name: 'Помощник',
      command: 'delete_contact',
      area: 'contacts',
      reason: 'delete',
      added: 0,
      changed: 0,
      removed: 1,
      records: [{ collection: 'contacts', id: 'contact-1', title: 'Invented Shop', kind: 'removed' }],
      more: 0,
      expires_in_secs: 120,
    }
    const closed: unknown[] = []
    const stop = listenMock('agent-approval-closed', (payload) => closed.push(payload))
    addMockAgentApproval(request)
    expect((await run('list_agent_approvals')) as AgentApprovalRequest[]).toEqual([request])
    await run('answer_agent_approval', { id: 'request-1', allow: true })
    expect(await run('list_agent_approvals')).toEqual([])
    expect(closed).toEqual([{ id: 'request-1', outcome: 'allowed' }])
    stop()
    await expect(run('answer_agent_approval', { id: 'request-1', allow: false })).rejects.toMatch(/^NOT_FOUND/)
  })

  it('«Отменить» undoes an agent change once, journals the owner and tells the window', async () => {
    seedMockAgents()
    const changed: unknown[] = []
    const stop = listenMock('agent-changed', (payload) => changed.push(payload))
    const before = (await run('get_agent_journal')) as AgentJournalEntryView[]
    const undoable = before.filter((line) => line.change_id !== null)
    expect(undoable.length).toBeGreaterThan(0)
    expect(before.filter((line) => line.kind !== 'change').every((line) => line.change_id === null)).toBe(true)
    const target = undoable[0]
    const changeId = target?.change_id ?? ''
    const undone = (await run('undo_agent_change', undefined, { changeId })) as AgentUndoView
    expect(undone).toEqual({
      restored: (target?.added ?? 0) + (target?.changed ?? 0) + (target?.removed ?? 0),
      left: 0,
    })
    const after = (await run('get_agent_journal')) as AgentJournalEntryView[]
    const line = after.find(
      (one) => one.at === target?.at && one.agent_id === target?.agent_id && one.kind === 'change',
    )
    expect(line?.undone).toBe(true)
    expect(line?.change_id).toBeNull()
    const owner = after.find((one) => one.agent_id === null)
    expect(owner?.command).toBe('undo')
    expect(owner?.change_id).toBeNull()
    expect(changed).toHaveLength(1)
    stop()
    await expect(run('undo_agent_change', undefined, { changeId })).rejects.toMatch(/^AGENT_UNDO_ALREADY/)
    await expect(run('undo_agent_change', undefined, { changeId: 'nope' })).rejects.toMatch(/^AGENT_UNDO_GONE/)
  })
})
