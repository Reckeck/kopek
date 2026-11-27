import { expect, test } from '../harness/app'

// A person's debt and the contact editor (mockup «08 People»): the mock's Sergey starts with no debt.
const SERGEY = '/contacts/mock-contact-sergey'
const PICK_FIRST_WALLET = `const row = document.querySelector('[data-reka-popper-content-wrapper] button[aria-pressed]'); if (!row) return false; row.click(); return true`
const hero = (pattern: string) =>
  `return /${pattern}/i.test(document.querySelector('[data-contact-hero]')?.textContent ?? '')`

test('a settled person records a debt, then «Записать возврат» returns it whole', async ({ app }) => {
  await app.unlock()
  await app.at(SERGEY)
  await app.waitFor(hero('в расчёте|settled'), 'no debt yet')
  // With nothing owed the hero's button records a debt (board 849307).
  await app.click('[data-contact-return]')
  await app.waitFor(`return document.querySelector('[data-people-debt]') !== null`, 'the debt sheet')
  await app.type('#people-debt-amount', '50')
  await app.click('#people-debt-store')
  await app.waitFor(PICK_FIRST_WALLET, 'a wallet picked')
  await app.click('[data-debt-save]')
  await app.waitFor(hero('вам должны|owes you'), 'the new debt')

  // The return sheet starts on the whole debt (board 849569).
  await app.click('[data-contact-return]')
  await app.waitFor(`return document.querySelector('[data-people-settle]') !== null`, 'the return sheet')
  expect(await app.exists('[data-settle-whole][aria-pressed="true"]')).toBe(true)
  await app.click('[data-wallet-plate]')
  await app.waitFor(PICK_FIRST_WALLET, 'a wallet picked')
  await app.click('[data-settle-save]')
  await app.waitFor(hero('в расчёте|settled'), 'the debt settled')
})

test('«+ Новый контакт» of «Контакты» creates a contact', async ({ app }) => {
  await app.unlock()
  await app.at('/contacts?view=contacts')
  await app.click('[data-contacts-new]')
  await app.waitFor(`return document.querySelector('[data-contact-editor]') !== null`, 'the contact editor')
  await app.click('[data-contact-save]')
  // An empty name is caught by the form, not sent.
  await app.waitFor(`return document.querySelector('[data-contact-editor] [data-invalid]') !== null`, 'the name error')
  await app.type('[data-contact-name]', 'Ашот')
  await app.click('[data-contact-save]')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-contacts-row], [data-debt-row]')].some((row) => row.textContent.includes('Ашот'))`,
    'the new contact',
  )
})
