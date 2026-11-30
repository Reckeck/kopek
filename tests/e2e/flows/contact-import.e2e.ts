// T149: «Импорт контактов» reads a vCard, lists only the new names, creates them; the undo would remove them.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const vcard = (width: number) =>
  [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:Иван Импортов ${width}`,
    'TEL;TYPE=CELL:+7 916 123-45-67',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:ООО «Импорт ${width}»`,
    `ORG:ООО «Импорт ${width}»`,
    'END:VCARD',
  ].join('\\n')

for (const width of [390, 1280] as const) {
  test(`contacts from a vCard at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/contacts?view=contacts', { width })
    await app.click('[data-contacts-import]')
    await app.page.eval(`
      const input = document.querySelector('[data-contact-import-input]')
      const transfer = new DataTransfer()
      transfer.items.add(new File(["${vcard(width)}"], 'contacts.vcf', { type: 'text/vcard' }))
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      return true`)
    await app.waitFor(`return document.querySelectorAll('[data-contact-import-list] li').length === 2`, 'two new names')
    await app.screenshot(`t149-import-${width}`)
    await app.page.eval(`document.querySelector('button[type=submit][form=contact-import-form]').click(); return true`)
    await app.waitFor(`return !document.querySelector('[data-contact-import]')`, 'the dialog closes')
    const kinds = await app.page.eval<string[]>(`${CALL}
      const list = await call('list_contacts')
      return list.filter((contact) => contact.name.includes('мпорт') && contact.name.includes('${width}')).map((contact) => contact.kind).sort()`)
    expect(kinds).toEqual(['company', 'person'])
  })
}
