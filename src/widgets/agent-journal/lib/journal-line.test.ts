import { describe, expect, it } from 'vitest'

import { changeCounts, lineKey, resultLabel, undoNeedsConfirm } from './journal-line'

const line = (over: Partial<AgentJournalEntryView>): AgentJournalEntryView => ({
  kind: 'change',
  at: '2026-12-13T10:00:00Z',
  last_at: '2026-12-13T10:00:00Z',
  count: 1,
  agent_id: 'agent-1',
  agent_name: 'Помощник',
  command: 'update_contact',
  area: 'Contacts',
  also_reads: [],
  added: 0,
  changed: 0,
  removed: 0,
  result: 'applied',
  undone: false,
  change_id: 'change-1',
  ...over,
})

describe('journal line', () => {
  it('writes the counts of a change only', () => {
    expect(changeCounts(line({ added: 1, changed: 2, removed: 3 }))).toBe('+1 ~2 −3')
    expect(changeCounts(line({ kind: 'read', added: 1 }))).toBe('')
  })

  it('names a result by its own key, then by the error text, then as it is', () => {
    const texts: Record<string, string> = {
      'agents.journal.result.applied': 'Applied',
      'errors.AGENT_FORBIDDEN': 'No right',
    }
    const t = (key: string) => texts[key] ?? key
    const te = (key: string) => key in texts
    expect(resultLabel(line({}), t, te)).toBe('Applied')
    expect(resultLabel(line({ kind: 'refused', result: 'AGENT_FORBIDDEN' }), t, te)).toBe('No right')
    expect(resultLabel(line({ kind: 'refused', result: 'WHATEVER' }), t, te)).toBe('WHATEVER')
  })

  it('keys a line by kind, agent, command and time', () => {
    expect(lineKey(line({ agent_id: null }))).toBe('change:owner:update_contact:2026-12-13T10:00:00Z')
  })

  it('asks before undoing a deletion or more than one record, not a single change', () => {
    expect(undoNeedsConfirm(line({ changed: 1 }))).toBe(false)
    expect(undoNeedsConfirm(line({ added: 1 }))).toBe(false)
    expect(undoNeedsConfirm(line({ removed: 1 }))).toBe(true)
    expect(undoNeedsConfirm(line({ changed: 2 }))).toBe(true)
    expect(undoNeedsConfirm(line({ added: 1, changed: 1 }))).toBe(true)
  })
})
