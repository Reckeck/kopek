import { describe, expect, it } from 'vitest'

import { contactMatches, contactRows, rowsOfGroup } from './contacts-list'

const contact = (id: string, name: string, kind: ContactKind, extra: Partial<Contact> = {}): Contact => ({
  id,
  name,
  kind,
  accounts: [],
  note: '',
  archived: false,
  created_at: '',
  group: '',
  ...extra,
})
const card: ContactAccount = {
  id: 'c',
  group: null,
  label: 'Тинькофф',
  kind: 'card',
  value: '5536 9137 8812 4417',
  currency: 'rub',
  network: null,
  active: true,
}
const contacts = [
  contact('o', 'Олег', 'person', { group: 'Друзья', accounts: [card] }),
  contact('s', 'skycapital', 'exchanger'),
  contact('r', 'ООО «Рассвет»', 'company'),
  contact('x', 'Старый', 'person', { archived: true }),
]
const summaries: ContactSummary[] = [
  {
    contact_id: 'o',
    tx_count: 1,
    last_tx_at: null,
    last_amount: null,
    last_asset: null,
    receivable_base: '200',
    payable_base: '0',
    missing_rate: false,
  },
]

describe('contacts list', () => {
  it('finds by name, group and a requisite, spaces or not', () => {
    expect(contactMatches(contacts[0] as Contact, 'друз')).toBe(true)
    expect(contactMatches(contacts[0] as Contact, '55369137')).toBe(true)
    expect(contactMatches(contacts[0] as Contact, 'лена')).toBe(false)
  })

  it('keeps the archive apart and narrows to the ones with a debt', () => {
    expect(contactRows(contacts, summaries, 'all', '').map((row) => row.id)).toEqual(['o', 'r', 's'])
    expect(contactRows(contacts, summaries, 'debt', '').map((row) => row.id)).toEqual(['o'])
    expect(contactRows(contacts, summaries, 'archive', '').map((row) => row.id)).toEqual(['x'])
  })

  it('puts exchangers with the companies', () => {
    const rows = contactRows(contacts, summaries, 'all', '')
    expect(rowsOfGroup(rows, 'people').map((row) => row.id)).toEqual(['o'])
    expect(rowsOfGroup(rows, 'companies').map((row) => row.id)).toEqual(['r', 's'])
  })
})
