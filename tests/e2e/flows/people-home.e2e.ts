import { expect, test } from '../harness/app'

// «Люди» in one column (owner 27.11, Q34): a person opens in the panel only on a click and closes again.
const PANEL = '[data-people-panel]'

test('a person of «Балансы» opens the panel on a click, «×» and Esc close it', async ({ app }) => {
  await app.unlock()
  await app.at('/contacts?view=balances')
  await app.waitFor(
    `return document.querySelector('[data-people-card="balances"] [data-debt-row]') !== null`,
    'the balances',
  )
  // Nobody is picked by default: no static person card.
  expect(await app.exists(PANEL)).toBe(false)
  expect(await app.exists('[data-people-summary]')).toBe(true)

  await app.click('[data-people-card="balances"] [data-debt-row]')
  await app.waitFor(
    `return document.querySelector('${PANEL}') !== null && location.search.includes('contact=')`,
    'the panel',
  )
  expect(await app.exists('[data-people-panel-history]')).toBe(true)
  await app.click('[data-detail-panel-close]')
  await app.waitFor(
    `return document.querySelector('${PANEL}') === null && !location.search.includes('contact=')`,
    'closed by ×',
  )

  await app.click('[data-people-card="balances"] [data-debt-row]')
  await app.waitFor(
    `return (document.querySelector('[data-people-panel-name]')?.textContent ?? '').trim() !== ''`,
    'the panel again',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${PANEL}') === null`, 'closed by Esc')
})

test('the events section stays with «Все ›» on «Люди»', async ({ app }) => {
  await app.unlock()
  await app.at('/contacts?view=balances')
  await app.waitFor(
    `return document.querySelector('[data-people-card="events"] [data-people-all]') !== null`,
    'the events section',
  )
  expect(await app.exists('[data-debts-months]')).toBe(true)
})
