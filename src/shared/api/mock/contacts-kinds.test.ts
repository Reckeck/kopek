import { describe, expect, it } from 'vitest'
import { mockFieldSet, mockProfileMissing } from './contacts-company'
import { mockPlanExchanger, mockPlanPerson } from './contacts-kinds'

const contact = (extra: Partial<Contact>): Contact => ({
  id: 'c',
  name: 'C',
  kind: 'person',
  accounts: [],
  note: '',
  archived: false,
  created_at: '',
  group: '',
  ...extra,
})

describe('contact kinds mock', () => {
  it('keeps a person birthday and refuses a bad one', () => {
    expect(mockPlanPerson(null, 'person', { birthday: ' 1990-04-12 ' })).toEqual({ birthday: '1990-04-12' })
    expect(() => mockPlanPerson(null, 'person', { birthday: '12.04.1990' })).toThrow()
  })

  it('keeps the stored sections when a form does not send them or the kind differs', () => {
    const stored = contact({ person: { birthday: '1990-04-12' }, exchanger: { platform: 'Telegram', p2p: true } })
    expect(mockPlanPerson(stored, 'person', undefined)).toBe(stored.person)
    expect(mockPlanExchanger(stored, 'company', { platform: 'X', p2p: false })).toBe(stored.exchanger)
    expect(mockPlanExchanger(null, 'exchanger', { platform: ' Bybit P2P ', p2p: true })).toEqual({
      platform: 'Bybit P2P',
      p2p: true,
    })
  })

  it('asks a client for the bank details too', () => {
    expect(mockFieldSet('de').fields.find((spec) => spec.field === 'iban')?.required).toBe(true)
    const bank = {
      bank_name: '',
      account: '',
      iban: '',
      bic: '',
      swift: '',
      correspondent_account: '',
      beneficiary_code: '',
      correspondent_bank: '',
    }
    const requisites = {
      country: 'DE',
      tax_id: 'DE123456789',
      kpp: '',
      registration_number: '',
      legal_address: 'Berlin',
      bank,
      signer: '',
      basis: '',
    }
    const client = {
      client: true,
      supplier: false,
      requisites,
      requisites_from: null,
      history: [],
      contact_person: '',
      docs_email: '',
      defaults: { language: '', currency: null, payment_days: null, template: '' },
    }
    expect(mockProfileMissing(client)).toEqual(['iban', 'swift'])
  })
})
