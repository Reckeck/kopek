import { expect, test } from '../harness/app'

// A shared event (mockup «08 People», «События»): the mock starts with «Шашлыки».
const EVENT = '/money/together/mock-event-skewers'

test('an event lists its purchases and switches tabs in the address', async ({ app }) => {
  await app.unlock()
  await app.at(EVENT)
  await app.waitFor(`return document.querySelector('[data-event-purchase]') !== null`, 'the purchases')
  expect(await app.exists('[data-route-placeholder]')).toBe(false)
  // Reka switches a tab on the pointer going down; the address is what keeps the tab.
  await app.at(`${EVENT}?tab=balances`)
  await app.waitFor(`return document.querySelector('[data-event-shares]') !== null`, 'the shares')
  expect(await app.exists('[data-event-tab="balances"][data-state="active"]')).toBe(true)
  await app.at(`${EVENT}?tab=plan`)
  await app.waitFor(`return document.querySelector('[data-event-plan-row]') !== null`, 'the plan')
})

test('a payment of «Кто кому» set off without an operation leaves the list', async ({ app }) => {
  await app.unlock()
  await app.at(`${EVENT}?tab=balances`)
  // The count before the payment is kept on the page, which is where the checks run.
  await app.waitFor(
    `window.__transfers = document.querySelectorAll('[data-event-transfer]').length; return window.__transfers > 0`,
    'who pays whom',
  )
  await app.click('[data-event-transfer]')
  await app.waitFor(`return document.querySelector('[data-event-pay]') !== null`, 'the payment sheet')
  await app.clickText('[data-event-pay-mode] button', 'Зачесть|Set off')
  await app.click('[data-event-pay-save]')
  await app.waitFor(
    `return document.querySelectorAll('[data-event-transfer]').length === window.__transfers - 1`,
    'one payment fewer',
  )
})

test('«Новое событие» in the head of «Люди» opens the new event over «Люди»', async ({ app }) => {
  await app.unlock()
  await app.at('/contacts?view=balances')
  await app.waitFor(`return document.querySelector('[data-people-new-event]') !== null`, 'the page head')
  await app.click('[data-people-new-event]')
  await app.waitFor(`return document.querySelector('[data-event-new]') !== null`, 'the new event sheet')
})
