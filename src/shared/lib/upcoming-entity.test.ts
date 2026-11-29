import { describe, expect, it } from 'vitest'

import { upcomingEntity } from './upcoming-entity'

describe('upcomingEntity', () => {
  it('maps an automation, a reminder and a loan payment to their cards', () => {
    expect(upcomingEntity({ kind: 'automation', source_id: 'a1' })).toEqual({ kind: 'automation', id: 'a1' })
    expect(upcomingEntity({ kind: 'reminder', source_id: 'r1' })).toEqual({ kind: 'reminder', id: 'r1' })
    expect(upcomingEntity({ kind: 'loan_payment', source_id: 's1' })).toEqual({ kind: 'store', id: 's1' })
  })

  it('leaves out what has no card', () => {
    expect(upcomingEntity({ kind: 'housing', source_id: 'h1' })).toBeNull()
    expect(upcomingEntity({ kind: 'debt', source_id: 'd1' })).toBeNull()
    expect(upcomingEntity({ kind: 'automation', source_id: '' })).toBeNull()
  })
})
