import { describe, expect, it } from 'vitest'

import { importedDraft, newOnes, parseContacts } from './contact-import'

const VCARD = `BEGIN:VCARD
VERSION:3.0
N:Петров;Иван;;;
FN:Иван Петров
TEL;TYPE=CELL:+7 916 123-45-67
EMAIL:ivan@example.com
END:VCARD
BEGIN:VCARD
VERSION:3.0
FN:ООО «Ромашка»
ORG:ООО «Ромашка»
NOTE:Клиент с 2025\\, договор
END:VCARD`

describe('contact-import', () => {
  it('reads people and companies from a vCard', () => {
    const [ivan, romashka] = parseContacts(VCARD)
    expect(ivan).toMatchObject({
      name: 'Иван Петров',
      company: false,
      phones: ['+7 916 123-45-67'],
      email: 'ivan@example.com',
    })
    expect(romashka).toMatchObject({ name: 'ООО «Ромашка»', company: true, note: 'Клиент с 2025, договор' })
  })

  it('reads a CSV with ; or , and quoted cells', () => {
    const csv = 'Name;ИНН;Country;Phone\n"Müller GmbH";DE123456789;de;\nАнна;;;"+7 900 000-00-00"\n;;;'
    const rows = parseContacts(csv)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ name: 'Müller GmbH', company: true, taxId: 'DE123456789', country: 'DE' })
    expect(rows[1]).toMatchObject({ name: 'Анна', company: false, phones: ['+7 900 000-00-00'] })
  })

  it('makes drafts: a company with its requisites, a person with the e-mail in the note', () => {
    const [ivan, romashka] = parseContacts(VCARD)
    if (!ivan || !romashka) throw new Error('two cards')
    expect(importedDraft(ivan)).toMatchObject({ kind: 'person', note: 'ivan@example.com' })
    expect(importedDraft(ivan).accounts).toHaveLength(1)
    const company = importedDraft({ ...romashka, taxId: '7701234567' })
    expect(company.kind).toBe('company')
    expect(company.company?.requisites.tax_id).toBe('7701234567')
  })

  it('leaves out names that are already contacts', () => {
    expect(newOnes(parseContacts(VCARD), [{ name: 'иван петров ' }]).map((contact) => contact.name)).toEqual([
      'ООО «Ромашка»',
    ])
  })
})
