import { describe, expect, it } from 'vitest'

import { rulePattern } from './rule-pattern'

const names: Record<string, string> = { sokolov: 'ИП Соколов' }
const nameOf = (id: string) => names[id] ?? ''

describe('rulePattern', () => {
  it('takes the contact name first, then the comment', () => {
    expect(rulePattern({ contact_id: 'sokolov', comment: 'обед' }, nameOf)).toBe('ИП Соколов')
    expect(rulePattern({ contact_id: null, comment: ' Кофемания ' }, nameOf)).toBe('Кофемания')
  })

  it('has nothing to match on without either', () => {
    expect(rulePattern({ contact_id: null, comment: '  ' }, nameOf)).toBeNull()
    expect(rulePattern({ contact_id: 'gone', comment: '' }, nameOf)).toBeNull()
  })
})
