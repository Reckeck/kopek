/**
 * Demo company contacts of the mock (boards «Contact — company», «— EU», «Contacts — duplicate»):
 * a Russian client with full requisites and a dated history, an EU client with a VAT ID, and a
 * «Ромашка» made on the fly that looks like the client.
 */

const blankBank: BankRequisites = {
  bank_name: '',
  account: '',
  iban: '',
  bic: '',
  swift: '',
  correspondent_account: '',
  beneficiary_code: '',
  correspondent_bank: '',
}

const romashkaNow: CompanyRequisites = {
  country: 'RU',
  tax_id: '7701234560',
  kpp: '770101001',
  registration_number: '1157746123457',
  legal_address: 'Москва, ул. Мясницкая, д. 12, оф. 4',
  bank: {
    ...blankBank,
    bank_name: 'Сбербанк',
    account: '40702810900000004323',
    bic: '044525225',
    correspondent_account: '30101810400000000225',
  },
  signer: 'директора Соколовой Е. В.',
  basis: 'Устав',
}

const romashka: Contact = {
  id: 'mock-contact-romashka',
  name: 'ООО «Ромашка»',
  kind: 'company',
  accounts: [],
  note: '',
  archived: false,
  created_at: '2025-12-01T09:00:00Z',
  group: '',
  company: {
    client: true,
    supplier: false,
    requisites: romashkaNow,
    requisites_from: '2026-11-03',
    history: [
      {
        valid_from: null,
        name: 'ООО «Ромашка»',
        requisites: { ...romashkaNow, kpp: '770901001', legal_address: 'Москва, ул. Покровка, д. 5' },
        replaced_at: '2026-03-14T09:00:00Z',
      },
      {
        valid_from: '2026-03-14',
        name: 'ООО «Ромашка»',
        requisites: { ...romashkaNow, legal_address: 'Москва, ул. Покровка, д. 5' },
        replaced_at: '2026-11-03T09:00:00Z',
      },
    ],
    contact_person: '',
    docs_email: 'docs@romashka.example',
    defaults: { language: 'ru', currency: 'rub', payment_days: 14, template: 'ru-invoice' },
  },
}

const muller: Contact = {
  id: 'mock-contact-muller',
  name: 'Müller Design GmbH',
  kind: 'company',
  accounts: [],
  note: '',
  archived: false,
  created_at: '2026-11-20T09:00:00Z',
  group: '',
  company: {
    client: true,
    supplier: false,
    requisites: {
      country: 'DE',
      tax_id: 'DE123456789',
      kpp: '',
      registration_number: 'HRB 123456 B',
      legal_address: 'Friedrichstraße 123, 10117 Berlin',
      bank: { ...blankBank, bank_name: 'Commerzbank', iban: 'DE89370400440532013000', swift: 'COBADEFFXXX' },
      signer: 'Geschäftsführerin A. Müller',
      basis: 'Satzung',
    },
    requisites_from: null,
    history: [],
    contact_person: 'Jonas Weber',
    docs_email: 'billing@mueller.example',
    defaults: { language: 'en+ru', currency: 'eur', payment_days: 14, template: 'eu-invoice' },
  },
}

/** Made on the fly from a regular operation: no requisites, looks like ООО «Ромашка». */
const romashkaOnTheFly: Contact = {
  id: 'mock-contact-romashka-fly',
  name: 'Ромашка',
  kind: 'company',
  accounts: [],
  note: '',
  archived: false,
  created_at: '2026-10-01T09:00:00Z',
  group: '',
  not_duplicates: [],
}

export const mockCompanyContacts: Contact[] = [romashka, muller, romashkaOnTheFly]
