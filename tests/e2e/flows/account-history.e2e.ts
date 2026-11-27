import { expect, test } from '../harness/app'

const VIEW = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.query.view`

// «Account — balance history» (board 442549) and «Account — statement» (board 442759): views of the account page (Q49).
test('the account sum opens its balance history, and «Все» there the statement', async ({ app }) => {
  await app.unlock()
  await app.at('/capital?open=everyday')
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
  await app.waitFor(`${VIEW} === 'statement'`, 'the statement')
  await app.waitFor(`return document.querySelector('[data-inout-chart] rect') !== null`, 'the in and out bars')
  expect(await app.exists('[data-tx-export]')).toBe(true)
})

test('the account settings open as a sheet over its page and close back to it (Q49)', async ({ app }) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    await app.at('/capital?open=everyday', { width })
    await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
    await app.click('[data-store-row]')
    await app.waitFor(`return document.querySelector('[data-account-card="about"]') !== null`, 'the account page')
    await app.click('[data-account-card="about"] a')
    await app.waitFor(
      `return document.querySelector('[data-overlay="wallet-settings"] [data-account-settings]') !== null`,
      'the settings sheet',
    )
    expect(await app.page.eval(VIEW)).toBe('settings')
    await app.press('Escape')
    await app.waitFor(`return document.querySelector('[data-overlay="wallet-settings"]') === null`, 'the sheet closed')
    expect(await app.page.eval(VIEW)).toBeUndefined()
    expect(await app.exists('[data-account-page]')).toBe(true)
  }
})
