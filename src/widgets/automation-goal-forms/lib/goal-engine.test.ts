import { describe, expect, it } from 'vitest'

import { blankRule, graphOfRule, type RuleDraft } from '@/shared/lib/rule-graph'

import { GOAL_ENGINE, goalOf } from './goal-engine'

const graph = (patch: Partial<RuleDraft>) =>
  JSON.stringify(graphOfRule({ ...blankRule(), store: 'card', target: 'cushion', ...patch }))

describe('goal ↔ engine', () => {
  it('saves each goal where the spec says', () => {
    expect(GOAL_ENGINE).toEqual({ regular: 'repeat', setAside: 'scheme', remind: 'reminder', watch: 'scheme' })
  })

  it('opens a repeat, a reminder and an alert in their goals', () => {
    expect(goalOf('repeat', null)?.goal).toBe('regular')
    expect(goalOf('reminder', null)?.goal).toBe('remind')
    expect(goalOf('alert', null)?.goal).toBe('watch')
  })

  it('opens a rule scheme in its goal, anything else in the canvas', () => {
    expect(goalOf('scheme', graph({ share: '10' }))?.goal).toBe('setAside')
    expect(goalOf('scheme', graph({ event: 'balance', action: 'notify', threshold: '100' }))?.goal).toBe('watch')
    expect(goalOf('scheme', graph({ event: 'schedule', action: 'payment', amount: '99' }))).toBeNull()
    expect(goalOf('scheme', '{broken')).toBeNull()
  })
})
