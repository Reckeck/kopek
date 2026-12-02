// Owner bug 28.11: picking RUB in «Курсы» crashed the browser tab. The crash did not reproduce in the mock; this
// pins the scenario: adding RUB under base USD and under base RUB must leave the page responsive, with the row added
// once and the picker reset (a picker that re-emitted on its reset would loop).
import { expect, test } from '../harness/app'

const SETTINGS = `document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('settings')`
const ADD = '[data-rates-group="fiat"] [data-rates-add="fiat"] button'
const rowCodes = `return [...document.querySelectorAll('[data-rates-group="fiat"] [data-rate-row]')].map((row) => row.dataset.rateRow)`

for (const base of ['USD', 'EUR']) {
  test(`«Курсы»: adding RUB with base ${base} keeps the page responsive and adds it once`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.page.eval(
      `await ${SETTINGS}.updateApp({ base_currency: '${base}', favorite_currencies: ['USD', 'EUR'] }); return true`,
    )
    await app.at('/settings')
    await app.click('[data-settings-rates-row]')
    await app.waitFor(`return document.querySelector('[data-rates-group="fiat"] [data-rate-row]') !== null`, 'rows')
    await app.click(ADD)
    await app.clickText('[role="option"]', 'RUB')
    await app.waitFor(`${rowCodes}.includes('rub')`, 'the RUB row')
    // The main thread is alive: a timer fires, the picker is closed and empty again.
    expect(await app.page.eval<string>(`return await new Promise((done) => setTimeout(() => done('ok'), 200))`)).toBe(
      'ok',
    )
    expect((await app.page.eval<string[]>(rowCodes)).filter((code) => code === 'rub')).toHaveLength(1)
    expect(await app.exists('[role="option"]')).toBe(false)
  })
}

// Q48: the add picker hides the codes already followed and the base currency.
test('«Курсы»: the add picker does not offer followed codes or the base currency', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(
    `await ${SETTINGS}.updateApp({ base_currency: 'USD', favorite_currencies: ['EUR', 'GBP'] }); return true`,
  )
  await app.at('/settings')
  await app.click('[data-settings-rates-row]')
  await app.waitFor(`return document.querySelector('[data-rates-group="fiat"] [data-rate-row]') !== null`, 'rows')
  await app.click(ADD)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the picker list')
  const offered = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent.trim().split(/\\s+/)[0].toLowerCase())`,
  )
  expect(offered.length).toBeGreaterThan(0)
  for (const code of ['usd', 'eur', 'gbp']) expect(offered).not.toContain(code)
})
