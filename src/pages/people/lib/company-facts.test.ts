import { describe, expect, it } from 'vitest'

import { companyFacts, shortAccount } from './company-facts'

const t = (key: string) => key

describe('company facts', () => {
  it('shortens a long account to its head and tail', () => {
    expect(shortAccount('40702810900000004321')).toBe('40702 810 … 4321')
    expect(shortAccount('044525225')).toBe('044525225')
  })

  it('joins ИНН and КПП and leaves empty fields out', () => {
    const facts = companyFacts(
      {
        country: 'RU',
        tax_id: '7701234560',
        kpp: '770101001',
        registration_number: '',
        legal_address: '',
        bank: {
          bank_name: '',
          account: '',
          iban: '',
          bic: '',
          swift: '',
          correspondent_account: '',
          beneficiary_code: '',
          correspondent_bank: '',
        },
        signer: '',
        basis: '',
      },
      t,
      'ru',
    )
    expect(facts.map((fact) => [fact.key, fact.value])).toEqual([
      ['country', 'Россия'],
      ['tax_id', '7701234560 / 770101001'],
    ])
  })
})
