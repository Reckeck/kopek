import { describe, expect, it } from 'vitest'

import { dequeue, enqueue, secondsLeft } from './queue'

const request = (id: string, expires = 120): AgentApprovalRequest => ({
  id,
  agent_id: 'agent-1',
  agent_name: 'Помощник',
  command: 'delete_transactions',
  area: 'operations',
  reason: 'delete',
  added: 0,
  changed: 0,
  removed: 2,
  records: [],
  more: 0,
  expires_in_secs: expires,
})

describe('approval queue', () => {
  it('queues each request once, oldest first', () => {
    const first = enqueue([], [request('a')], 1000)
    const both = enqueue(first, [request('a'), request('b')], 2000)
    expect(both.map((item) => item.request.id)).toEqual(['a', 'b'])
    expect(both[0]?.receivedAt).toBe(1000)
  })

  it('drops a closed request', () => {
    const queue = enqueue([], [request('a'), request('b')], 0)
    expect(dequeue(queue, 'a').map((item) => item.request.id)).toEqual(['b'])
  })

  it('counts down from the arrival', () => {
    const [item] = enqueue([], [request('a', 120)], 0)
    if (!item) throw new Error('queued')
    expect(secondsLeft(item, 0)).toBe(120)
    expect(secondsLeft(item, 30_500)).toBe(90)
    expect(secondsLeft(item, 500_000)).toBe(0)
  })
})
