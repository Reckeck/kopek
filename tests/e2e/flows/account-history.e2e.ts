import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.name`

// «Account — balance history» (board 442549) and «Account — statement» (board 442759).
test('the account sum opens its balance history, and «Все» there the statement', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth?open=everyday')
  await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
  await app.click('[data-store-row]')
  await app.waitFor(`return document.querySelector('[data-account-balance]') !== null`, 'the account page')
  await app.click('[data-account-balance]')
  await app.waitFor(`return document.querySelector('[data-balance-chart] svg') !== null`, 'the balance chart')
  expect(await app.exists('[data-account-card="month"]')).toBe(true)

  await app.click('[data-balance-range-item="year"]')
  await app.waitFor(
    `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.query.range === 'year'`,
    'the range in the URL',
  )

  await app.clickText('[data-account-card="operations"] a', '^(Все|All)')
  await app.waitFor(`${ROUTE} === 'wallet-statement'`, 'the statement')
  await app.waitFor(`return document.querySelector('[data-inout-chart] rect') !== null`, 'the in and out bars')
  expect(await app.exists('[data-tx-export]')).toBe(true)
})
