import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`

// «Счета» became «Капитал» (Q37): the old page and its named links land on Capital, account pages keep their paths.
test('the old accounts page redirects to «Капитал»', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await app.page.eval(
    `${ROUTE.replace('return ', 'await ').replace('.$route', '.$router.push')}('/stores'); return true`,
  )
  await app.waitFor(`${ROUTE}.name === 'money-wealth'`, 'the redirect to Capital')
  await app.waitFor(`return document.querySelector('[data-capital-classes]') !== null`, 'what the capital is made of')
  expect(await app.exists('[data-route-placeholder]')).toBe(false)
})

test('a class opens in place to its accounts and closes again', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-capital-class-toggle]') !== null`,
    'the classes',
  )
  expect(await app.exists('[data-capital-class="everyday"] [data-store-row]')).toBe(false)
  await app.click('[data-capital-class="everyday"] [data-capital-class-toggle]')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-store-row]') !== null`,
    'its accounts',
  )
  // Sub-accounts sit under their parent, one step in; the open class is kept in the URL for Back.
  expect(await app.exists('[data-capital-class="everyday"] [data-store-row][data-depth="1"]')).toBe(true)
  await app.waitFor(`${ROUTE}.query.open === 'everyday'`, 'the open class in the URL')
  await app.click('[data-capital-class="everyday"] [data-capital-class-toggle]')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-store-row]') === null`,
    'the class closed',
  )
})

test('an account row opens its page', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth?open=everyday')
  await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
  await app.click('[data-store-row]')
  await app.waitFor(`${ROUTE}.name === 'wallet'`, 'the account page')
})

test('the range switch picks another span and the change follows it', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth')
  await app.waitFor(`return document.querySelector('[data-range="quarter"]') !== null`, 'the range switch')
  await app.click('[data-range="quarter"]')
  await app.waitFor(
    `return document.querySelector('[data-range="quarter"]')?.getAttribute('data-state') === 'on'`,
    'the span to be lit',
  )
  await app.waitFor(
    `return /3 (месяца|months)/.test(document.querySelector('[data-net-worth]')?.textContent ?? '')`,
    'the change over 3 months',
  )
})

test('«Капитал» shows the capital and its classes in both themes', async ({ app }) => {
  await app.unlock()
  for (const theme of ['light', 'dark'] as const) {
    await app.at('/money/wealth', { theme })
    await app.waitFor(`return document.querySelector('[data-net-worth-total]') !== null`, `the hero in ${theme}`)
    expect(await app.exists('[data-capital-classes] [data-capital-class-share]')).toBe(true)
  }
})

test('the crypto class links to «Крипто» with its coins while the module is on', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/money/wealth?open=crypto')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="crypto"] [data-store-row]') !== null`,
    'the crypto class open',
  )
  await app.waitFor(`return document.querySelector('[data-capital-crypto-row]') !== null`, 'the coins and DeFi row')
  await app.click('[data-capital-crypto-row]')
  await app.waitFor(`return document.querySelector('[data-crypto-more]') !== null`, '«Крипто»')
  expect(await app.exists('[data-crypto-assets] [data-crypto-asset]')).toBe(true)
})
