// Budget rework Q7, «По валютам» on the month page: one row per currency, the biggest budget-currency value first,
// the switch «Повседневные / Все», the accounts in place, and a currency's panel (a sheet on a phone) with its accounts
// and the operations in it. Nothing widens the page.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const BLOCK = '[data-month-currencies]'
const ready = `return document.querySelector('${BLOCK} [data-currencies-rows]') !== null`
const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`
const shown = `return [...document.querySelectorAll('${BLOCK} [data-currency-row]')].map((row) => row.dataset.currencyRow)`

const report = (everydayOnly: boolean) =>
  `${CALL} return await call('get_money_by_currency', { everydayOnly: ${everydayOnly} })`

test('one row per currency, the biggest first, and the switch reads only the everyday accounts', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the currencies')
  expect(await app.text(`${BLOCK} [data-currencies-title]`)).toBe('По валютам')
  const all = await app.page.eval<MoneyByCurrency>(report(false))
  expect(all.rows.length).toBeGreaterThan(0)
  expect(await app.page.eval<string[]>(shown)).toEqual(all.rows.map((row) => row.currency))
  const values = all.rows.filter((row) => row.value !== null).map((row) => Number(row.value))
  expect(values).toEqual([...values].sort((left, right) => right - left))
  expect(await app.text(`${BLOCK} [data-currencies-total]`)).toMatch(/^всего ≈ .*\d/)
  // The budget currency carries no «≈», a foreign one does.
  for (const row of all.rows.filter((entry) => entry.value !== null)) {
    const value = await app.exists(`[data-currency-row="${row.currency}"] [data-currency-value]`)
    expect(value).toBe(row.currency !== all.currency)
  }

  const everyday = await app.page.eval<MoneyByCurrency>(report(true))
  await app.click(`${BLOCK} [data-currencies-scope-chip="everyday"]`)
  await app.waitFor(
    `return JSON.stringify(${shown.replace('return ', '')}) === ${JSON.stringify(JSON.stringify(everyday.rows.map((row) => row.currency)))}`,
    'the everyday rows',
  )
  expect(await app.page.eval<boolean>(fits)).toBe(true)
})

test('a currency lists its accounts in place and opens its panel with the operations in it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the currencies')
  const first = (await app.page.eval<MoneyByCurrency>(report(false))).rows[0]
  const row = `[data-currency-row="${first.currency}"]`

  await app.click(`${row} [data-currency-expand]`)
  await app.waitFor(`return document.querySelector('${row} [data-currency-accounts]') !== null`, 'the accounts')
  const accounts = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('${row} [data-currency-account]')].map((el) => el.dataset.currencyAccount)`,
  )
  expect(accounts).toEqual(first.accounts.map((account) => account.store_id))

  await app.click(`${row} [data-currency-pick]`)
  await app.waitFor(
    `return document.querySelector('[data-currency-panel] [data-currency-detail]') !== null`,
    'the panel',
  )
  expect(await app.text('[data-currency-panel] [data-currency-detail-title]')).toContain(first.currency.toUpperCase())
  const listed = await app.page.eval<number>(
    `return document.querySelectorAll('[data-currency-panel] [data-currency-detail-account]').length`,
  )
  expect(listed).toBe(first.accounts.length)
  await app.waitFor(`return document.querySelector('[data-currency-feed] [data-feed-row]') !== null`, 'the feed')
  expect(await app.page.eval<boolean>(fits)).toBe(true)

  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-currency-panel]') === null`, 'the panel closes')
})

test('on a phone the currency opens in a sheet and nothing scrolls sideways', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 390 })
  await app.waitFor(ready, 'the currencies')
  expect(await app.page.eval<boolean>(fits)).toBe(true)
  const first = (await app.page.eval<MoneyByCurrency>(report(false))).rows[0]
  await app.click(`[data-currency-row="${first.currency}"] [data-currency-pick]`)
  await app.waitFor(
    `return document.querySelector('[data-currency-sheet] [data-currency-detail]') !== null`,
    'the sheet',
  )
  expect(await app.page.eval<boolean>(fits)).toBe(true)
})
