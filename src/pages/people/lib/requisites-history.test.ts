import { describe, expect, it } from 'vitest'

import { dayBefore, longDay, requisitesHistory } from './requisites-history'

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
const requisites = (address: string, kpp = '770101001'): CompanyRequisites => ({
  country: 'RU',
  tax_id: '7701234560',
  kpp,
  registration_number: '',
  legal_address: address,
  bank,
  signer: '',
  basis: '',
})
const profile: CompanyProfile = {
  client: true,
  supplier: false,
  requisites: requisites('Мясницкая'),
  requisites_from: '2026-11-03',
  history: [
    { valid_from: null, name: 'Р', requisites: requisites('Покровка', '770901001'), replaced_at: '' },
    { valid_from: '2026-03-14', name: 'Р', requisites: requisites('Покровка'), replaced_at: '' },
  ],
  contact_person: '',
  docs_email: '',
  defaults: { language: '', currency: null, payment_days: null, template: '' },
}

describe('requisites history', () => {
  it('lists the versions newest first with their spans', () => {
    const entries = requisitesHistory('Р', profile)
    expect(entries.map((entry) => [entry.from, entry.until, entry.current])).toEqual([
      ['2026-11-03', null, true],
      ['2026-03-14', '2026-11-02', false],
      [null, '2026-03-13', false],
    ])
  })

  it('says what each version changed', () => {
    const [current, middle, first] = requisitesHistory('Р', profile)
    expect(current?.changed).toEqual([{ field: 'legal_address', value: 'Мясницкая' }])
    expect(middle?.changed).toEqual([{ field: 'legal_address', value: 'Покровка' }])
    expect(first?.changed).toEqual([{ field: 'kpp', value: '770901001' }])
  })

  it('reads days', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28')
    expect(longDay('2026-11-03', 'ru')).toBe('3 ноября 2026')
  })
})
