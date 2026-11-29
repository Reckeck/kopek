import { describe, expect, it } from 'vitest'
import { mockDuplicates, mockFieldSet, mockOverviews, mockPlanCompany, mockRequisitesAt } from './contacts-company'
import { mockCompanyContacts } from './contacts-company-seed'

const [romashka, muller, onTheFly] = mockCompanyContacts

describe('typed contacts mock', () => {
  it('lists the company columns and filters by role', () => {
    const clients = mockOverviews(mockCompanyContacts, { role: 'client', missing_only: false, include_archived: false })
    expect(clients.map((row) => [row.name, row.country, row.tax_id])).toEqual([
      ['ООО «Ромашка»', 'RU', '7701234560'],
      ['Müller Design GmbH', 'DE', 'DE123456789'],
    ])
  })

  it('offers the contact made on the fly as a duplicate of the client', () => {
    expect(mockDuplicates(mockCompanyContacts)).toEqual([
      { contact_id: romashka.id, other_id: onTheFly.id, reason: 'similar_name' },
    ])
  })

  it('answers the requisites in effect on a day', () => {
    expect(mockRequisitesAt(romashka, '2026-11-02')?.requisites.legal_address).toBe('Москва, ул. Покровка, д. 5')
    expect(mockRequisitesAt(romashka, '2026-11-27')?.current).toBe(true)
    expect(mockRequisitesAt(muller, '2020-01-01')?.current).toBe(true)
  })

  it('keeps the stored profile when a form does not send one', () => {
    expect(mockPlanCompany(romashka, 'company', romashka.name, undefined)).toBe(romashka.company)
  })

  it('refuses an INN with wrong control digits', () => {
    const profile = romashka.company as CompanyProfile
    const draft = { ...profile, requisites: { ...profile.requisites, tax_id: '7701234567' } }
    expect(() => mockPlanCompany(null, 'company', 'X', draft)).toThrow()
  })

  it('gives the EU set with a required VAT ID', () => {
    const fields = mockFieldSet('de')
    expect(fields.set).toBe('eu')
    expect(fields.fields.find((spec) => spec.field === 'tax_id')?.required).toBe(true)
  })
})
