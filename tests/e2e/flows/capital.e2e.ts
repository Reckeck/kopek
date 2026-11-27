import { expect, test } from '../harness/app'

// «Счета» (mockup «10 Accounts»): the capital card, then the accounts in group cards.
test('the accounts screen shows the capital and the accounts in group cards', async ({ app }) => {
  await app.unlock()
  await app.at('/stores')
  await app.waitFor(`return document.querySelector('[data-accounts-capital]') !== null`, 'the capital card')
  expect(await app.exists('[data-route-placeholder]')).toBe(false)
  expect(await app.exists('[data-account-group] [data-store-row]')).toBe(true)
})

test('the range switch picks another span of the capital line', async ({ app }) => {
  await app.unlock()
  // The capital line and its span live on «Капитал» (boards 441287, 441799).
  await app.at('/money/wealth')
  await app.waitFor(`return document.querySelector('[data-range="quarter"]') !== null`, 'the range switch')
  await app.click('[data-range="quarter"]')
  await app.waitFor(
    `return document.querySelector('[data-range="quarter"]')?.getAttribute('data-state') === 'on'`,
    'the span to be lit',
  )
})

test('an account row opens its page', async ({ app }) => {
  await app.unlock()
  await app.at('/stores')
  await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
  await app.click('[data-store-row]')
  await app.waitFor(
    `return /^\\/stores\\/[^/]+$/.test(location.pathname + location.hash.replace('#', ''))
    || document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.name === 'wallet'`,
    'the account page',
  )
})

test('«Капитал» shows the capital, its shares and the accounts in both themes', async ({ app }) => {
  await app.unlock()
  for (const theme of ['light', 'dark'] as const) {
    await app.at('/money/wealth', { theme })
    await app.waitFor(`return document.querySelector('[data-net-worth-total]') !== null`, `the hero in ${theme}`)
    expect(await app.exists('[data-capital-allocation]')).toBe(true)
    expect(await app.exists('[data-capital-accounts] [data-store-row]')).toBe(true)
  }
})

test('the crypto row of «Капитал» opens «Крипто» with its coins', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/money/wealth')
  await app.waitFor(`return document.querySelector('[data-capital-crypto-row]') !== null`, 'the crypto row')
  await app.click('[data-capital-crypto-row]')
  await app.waitFor(`return document.querySelector('[data-crypto-more]') !== null`, '«Крипто»')
  expect(await app.exists('[data-crypto-assets] [data-crypto-asset]')).toBe(true)
})
