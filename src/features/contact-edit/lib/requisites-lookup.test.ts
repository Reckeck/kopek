import { describe, expect, it } from 'vitest'

import { blankRequisites } from './company-fields'
import { filledRequisites, lookupErrorKey, lookupNumber, registryOf } from './requisites-lookup'

describe('requisites-lookup', () => {
  it('asks EGRUL for RU, VIES for EU, nothing elsewhere', () => {
    expect(registryOf('ru')).toBe('egrul')
    expect(registryOf('eu')).toBe('vies')
    expect(registryOf('ge')).toBeNull()
  })

  it('puts the country before a bare VAT ID, EL for Greece', () => {
    expect(lookupNumber('vies', '811 907 980', 'DE')).toBe('DE811907980')
    expect(lookupNumber('vies', '094014298', 'GR')).toBe('EL094014298')
    expect(lookupNumber('vies', 'nl004495445b01', 'NL')).toBe('NL004495445B01')
    expect(lookupNumber('egrul', '7707 083893', 'RU')).toBe('7707083893')
  })

  it('fills only what was found and keeps the bank', () => {
    const current = {
      ...blankRequisites('RU'),
      legal_address: 'typed',
      bank: { ...blankRequisites().bank, bic: '044525225' },
    }
    const found = { ...blankRequisites('RU'), tax_id: '7707083893', kpp: '773601001' }
    const filled = filledRequisites(current, found)
    expect(filled.kpp).toBe('773601001')
    expect(filled.legal_address).toBe('typed')
    expect(filled.bank.bic).toBe('044525225')
  })

  it('names the failure: no network, captcha, unknown number', () => {
    expect(lookupErrorKey({ code: 'NETWORK', message: 'offline' })).toBe('requisitesLookup.offline')
    expect(lookupErrorKey({ code: 'NETWORK', message: 'captcha' })).toBe('requisitesLookup.captcha')
    expect(lookupErrorKey({ code: 'MISSING', message: 'x' })).toBe('requisitesLookup.notFound')
    expect(lookupErrorKey({ code: 'NETWORK', message: 'unavailable: 503' })).toBe('requisitesLookup.unavailable')
  })
})
