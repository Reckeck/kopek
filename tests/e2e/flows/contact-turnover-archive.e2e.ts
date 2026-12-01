// A contact's page shows the turnover (sent and received over all time); the contact's sheet archives it and brings it
// back (the commands get_contact_turnover and archive_contact).
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const contactWithOperations = `${CALL}
  const contacts = await call('list_contacts')
  for (const contact of contacts) {
    const turnover = await call('get_contact_turnover', { input: { contact_id: contact.id, account_id: null } })
    if (turnover.tx_count > 0) return contact.id
  }
  return ''`

for (const width of [1280, 390] as const) {
  test(`the turnover is shown and the contact is archived at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/contacts', { width })
    const id = await app.page.eval<string>(contactWithOperations)
    expect(id).not.toBe('')
    await app.at(`/contacts/${id}`, { width })
    await app.waitFor(
      `return document.querySelector('[data-contact-turnover-row="sent"]') !== null`,
      'the turnover card',
    )
    await app.screenshot(`contact-turnover-${width}`)
    await app.clickText('[data-contact-requisites-card] button, [data-contact-requisites-card] a', 'Изменить')
    await app.waitFor(`return document.querySelector('[data-contact-archive]') !== null`, 'the contact sheet')
    const was = await app.page.eval<boolean>(
      `${CALL} return (await call('list_contacts')).find((contact) => contact.id === ${JSON.stringify(id)}).archived`,
    )
    await app.click('[data-contact-archive]')
    await app.waitFor(
      `${CALL} return (await call('list_contacts')).find((contact) => contact.id === ${JSON.stringify(id)}).archived === ${!was}`,
      'the archive flag flips',
    )
    await app.screenshot(`contact-archived-${width}`)
  })
}
