import { describe, expect, it } from 'vitest'

import { AGENT_AREAS, areaKey, rightsCount, splitAgents } from './areas'

const none = Object.fromEntries(AGENT_AREAS.map((area) => [area, 'none'])) as AgentRights

describe('agent areas', () => {
  it('lists the twelve areas once', () => {
    expect(new Set(AGENT_AREAS).size).toBe(12)
  })

  it('counts read and write areas apart', () => {
    expect(rightsCount({ ...none, operations: 'read_write', reports: 'read', contacts: 'read' })).toEqual({
      read: 2,
      write: 1,
    })
    expect(rightsCount(none)).toEqual({ read: 0, write: 0 })
  })

  it('reads both spellings of an area', () => {
    expect(areaKey('Operations')).toBe('operations')
    expect(areaKey('DevicesSync')).toBe('devices_sync')
    expect(areaKey('crypto')).toBe('crypto')
  })

  it('puts revoked agents apart, newest revoke first', () => {
    const agent = (id: string, revoked: string | null): AgentView => ({
      id,
      name: id,
      created_at: '2026-12-01T00:00:00Z',
      last_seen: null,
      rights: none,
      ask_every_change: false,
      revoked_at: revoked,
    })
    const split = splitAgents([
      agent('a', null),
      agent('b', '2026-12-02T00:00:00Z'),
      agent('c', '2026-12-05T00:00:00Z'),
    ])
    expect(split.active.map((one) => one.id)).toEqual(['a'])
    expect(split.revoked.map((one) => one.id)).toEqual(['c', 'b'])
  })
})
