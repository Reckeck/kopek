import { describe, expect, it } from 'vitest'

import { contactDraft, contactGroups, requisiteDetail, requisiteFrom, requisiteTitle } from './contact-draft'

const account = (patch: Partial<ContactAccount>): ContactAccount => ({
  id: 'a1',
  group: null,
  label: '',
  kind: 'other',
  value: '',
  currency: null,
  network: null,
  active: true,
  ...patch,
})

const contact = (patch: Partial<Contact>): Contact => ({
  id: 'c1',
  name: 'Ашот',
  kind: 'exchanger',
  accounts: [],
  note: '',
  archived: false,
  created_at: '',
  group: '',
  ...patch,
})

describe('contactDraft', () => {
  it('starts a new contact as a person', () => {
    expect(contactDraft(null)).toEqual({ name: '', kind: 'person', note: '', group: '', accounts: [] })
  })

  it('keeps only the live requisites of an edited contact', () => {
    const draft = contactDraft(contact({ accounts: [account({ id: 'live' }), account({ id: 'old', active: false })] }))
    expect(draft.accounts.map((entry) => entry.id)).toEqual(['live'])
    expect(draft.kind).toBe('exchanger')
  })
})

describe('requisiteFrom', () => {
  it('finds a card from its number', () => {
    const found = requisiteFrom('4111 1111 1111 1111', ' Тинькофф ', 'rub')
    expect(found).toMatchObject({ id: '', kind: 'card', label: 'Тинькофф', currency: 'rub' })
  })

  it('finds a tron address', () => {
    expect(requisiteFrom('TQ7kFtmdLQo3tSLR1kH2QYBXtKcbx9x9Lp')).toMatchObject({
      kind: 'crypto_address',
      network: 'tron',
    })
  })
})

describe('requisiteTitle', () => {
  it('shows a card by its bank and last digits', () => {
    expect(requisiteTitle(account({ kind: 'card', label: 'Тинькофф', value: '4111 1111 1111 4412' }))).toBe(
      'Тинькофф •• 4412',
    )
  })

  it('shortens an address', () => {
    expect(requisiteTitle(account({ kind: 'crypto_address', value: 'TQ7kFtmdLQo3tSLR1kH2QYBXtKcbx9x9Lp' }))).toBe(
      'TQ7k…x9Lp',
    )
  })
})

describe('requisiteDetail', () => {
  it('names a fiat currency by its symbol and an address by its token and standard', () => {
    expect(requisiteDetail(account({ kind: 'card', currency: 'rub' }), () => '₽')).toBe('₽')
    expect(requisiteDetail(account({ kind: 'crypto_address', currency: 'usdt', network: 'tron' }), () => '')).toBe(
      'USDT, TRC20',
    )
  })
})

describe('contactGroups', () => {
  it('lists each group once, sorted', () => {
    expect(
      contactGroups([
        contact({ group: 'Обмен' }),
        contact({ group: ' Друзья ' }),
        contact({ group: 'Обмен' }),
        contact({}),
      ]),
    ).toEqual(['Друзья', 'Обмен'])
  })
})
