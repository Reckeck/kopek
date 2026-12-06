import { expect, test } from '../harness/app'

const VIEW = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.query.view`

// «Account — balance history» (board 442549) and «Account — statement» (board 442759): views of the account page (Q49).
test('the account sum opens its balance history; the statement is the tab beside it', async ({ app }) => {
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

  // The operations feed has no «Все ›» that leaves the view (budget rework, W1): the statement is its own tab.
  expect(await app.exists('[data-account-card="operations"] a')).toBe(false)
  await app.waitFor(
    `return document.querySelector('[data-tour="wallet-views"] [role="tab"][id$="-trigger-statement"]') !== null`,
    'the statement tab',
  )
  await app.page.eval(
    `document.querySelector('[data-tour="wallet-views"] [role="tab"][id$="-trigger-statement"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
  )
  await app.waitFor(`${VIEW} === 'statement'`, 'the statement')
  await app.waitFor(`return document.querySelector('[data-inout-chart] rect') !== null`, 'the in and out bars')
  expect(await app.exists('[data-tx-export]')).toBe(true)
})

test('the account settings sit on its page in place of «О счёте», with no sheet and no «Настройки счёта» (Q68)', async ({
  app,
}) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    await app.at('/capital?open=everyday', { width })
    await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
    await app.click('[data-store-row]')
    await app.waitFor(
      `return document.querySelector('[data-account-page] [data-account-settings]') !== null`,
      'the settings',
    )
    expect(await app.exists('[data-account-card="about"]')).toBe(false)
    expect(await app.exists('[data-account-action="settings"]')).toBe(false)
    expect(await app.exists('[data-account-automations]')).toBe(true)
    await app.click('[data-account-change]')
    await app.waitFor(`return document.querySelector('[data-overlay="account-change"]') !== null`, 'the change dialog')
    await app.press('Escape')
    await app.waitFor(`return document.querySelector('[data-overlay="account-change"]') === null`, 'the dialog closed')
    expect(await app.page.eval(VIEW)).toBeUndefined()
  }
})
