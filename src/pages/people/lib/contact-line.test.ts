import { describe, expect, it } from 'vitest'

import { contactLine } from './contact-line'
import type { ContactListRow } from './contacts-list'

const row = (extra: Partial<ContactListRow>): ContactListRow => ({
  id: 'r',
  name: 'R',
  kind: 'company',
  group: 'Работа',
  net: 0,
  receivable: 0,
  payable: 0,
  due: null,
  note: '',
  missingRate: false,
  country: '',
  taxId: '',
  client: false,
  supplier: false,
  missing: 0,
  lookalike: '',
  ...extra,
})
const t = (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key)

describe('contact line', () => {
  it('reads the role of a company, then the group', () => {
    expect(contactLine(row({ client: true }), t)).toBe('companyfields.role.client · Работа')
  })

  it('leaves the group out when nested under it and flags what to do', () => {
    expect(contactLine(row({ missing: 2, lookalike: 'X' }), t, false)).toBe(
      'contactkind.company · contactDuplicates.lookalike:{"name":"X"} · contactsScreen.incomplete',
    )
  })
})
