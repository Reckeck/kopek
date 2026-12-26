import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`

// «Счета» became «Капитал» (Q37): the backend links to it by name (`routes.rs`, CAPITAL = `money-wealth`; Q49: no `/stores`).
test('the backend-linked Capital name opens «Капитал»', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await app.page.eval(
    `${ROUTE.replace('return ', 'await ').replace('.$route', '.$router.push')}({ name: 'money-wealth' }); return true`,
  )
  await app.waitFor(`${ROUTE}.name === 'money-wealth'`, 'Capital')
  await app.waitFor(`return document.querySelector('[data-capital-classes]') !== null`, 'what the capital is made of')
  expect(await app.exists('[data-route-placeholder]')).toBe(false)
})

// Owner, 29.11: «Из чего состоит» opens by default — every class shows its accounts; a closed one stays closed in the URL.
test('every class is open by default, closes in place and opens again', async ({ app }) => {
  await app.unlock()
  await app.at('/capital')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-store-row]') !== null`,
    'the accounts of an open class',
  )
  // Sub-accounts sit under their parent, one step in.
  expect(await app.exists('[data-capital-class="everyday"] [data-store-row][data-depth="1"]')).toBe(true)
  await app.click('[data-capital-class="everyday"] [data-capital-class-toggle]')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-store-row]') === null`,
    'the class closed',
  )
  await app.waitFor(
    `${ROUTE}.query.open !== undefined && !${ROUTE.replace('return ', '')}.query.open.split(',').includes('everyday')`,
    'the closed class kept in the URL',
  )
  await app.click('[data-capital-class="everyday"] [data-capital-class-toggle]')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="everyday"] [data-store-row]') !== null`,
    'the class open again',
  )
})

test('an account row opens its page', async ({ app }) => {
  await app.unlock()
  await app.at('/capital?open=everyday')
  await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
  await app.click('[data-store-row]')
  await app.waitFor(`${ROUTE}.name === 'wallet'`, 'the account page')
})

test('the range switch picks another span and the change follows it', async ({ app }) => {
  await app.unlock()
  await app.at('/capital')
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
    await app.at('/capital', { theme })
    await app.waitFor(`return document.querySelector('[data-net-worth-total]') !== null`, `the hero in ${theme}`)
    expect(await app.exists('[data-capital-classes] [data-capital-class-share]')).toBe(true)
  }
})

test('the crypto class links to «Крипто» with its coins while the module is on', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/capital?open=crypto')
  await app.waitFor(
    `return document.querySelector('[data-capital-class="crypto"] [data-store-row]') !== null`,
    'the crypto class open',
  )
  await app.waitFor(`return document.querySelector('[data-capital-crypto-row]') !== null`, 'the coins and DeFi row')
  await app.click('[data-capital-crypto-row]')
  await app.waitFor(`return document.querySelector('[data-crypto-more]') !== null`, '«Крипто»')
  expect(await app.exists('[data-crypto-assets] [data-crypto-asset]')).toBe(true)
})

// Walk-fixes T5: an exchange connected by its API key counts in «Адреса и биржи».
test('«Адреса и биржи» counts an exchange connected by its API key', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  await app.at('/crypto', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-crypto-more-addresses]') !== null`, 'the addresses row')
  await app.waitFor(
    `return !/ничего не подключено/.test(document.querySelector('[data-crypto-more-addresses]').textContent)`,
    'a connected exchange counted',
  )
})

// Owner, 26.12: «сколько было в капитале» — the figures follow a picked day, «Сегодня» brings the live ones back.
test('a past day changes the capital and «Сегодня» returns the live figures', async ({ app }) => {
  const total = `return document.querySelector('[data-net-worth-total]')?.textContent?.trim() ?? ''`
  await app.unlock()
  await app.at('/capital')
  await app.waitFor(`return document.querySelector('[data-net-worth-total]') !== null`, 'the live capital')
  expect(await app.exists('[data-capital-at-pick]')).toBe(true)
  const live = (await app.page.eval(total)) as string
  await app.page.eval(
    `${ROUTE.replace('return ', 'await ').replace('.$route', '.$router.push')}({ name: 'money-wealth', query: { at: '2026-02-15' } }); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-capital-at-reset]')?.disabled === false`,
    '«Сегодня» to be ready on a past day',
  )
  await app.waitFor(`${total.replace('return ', 'return (')}) !== ${JSON.stringify(live)}`, 'the figure of that day')
  await app.click('[data-capital-at-reset]')
  await app.waitFor(`${total.replace('return ', 'return (')}) === ${JSON.stringify(live)}`, 'the live figure again')
  await app.waitFor(
    `return document.querySelector('[data-capital-at-reset]')?.disabled === true`,
    '«Сегодня» quiet again',
  )
})
