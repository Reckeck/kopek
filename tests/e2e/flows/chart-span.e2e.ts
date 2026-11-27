import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`

// A span on a time chart: kept in the address, read in the card's headline, cleared by «×».
test('a span in the address shades the capital chart and reads in the headline until «×»', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth?from=2026-03-01&to=2026-07-31')
  await app.waitFor(`return document.querySelector('[data-chart-span-band]') !== null`, 'the shaded span')
  expect(await app.exists('[data-chart-span-head]')).toBe(true)
  expect(await app.exists('[data-chart-span-link]')).toBe(true)
  await app.click('[data-chart-span-clear]')
  await app.waitFor(`return document.querySelector('[data-chart-span-band]') === null`, 'the span gone')
  expect(await app.page.eval(`${ROUTE}.query.from ?? null`)).toBe(null)
})

test('«Операции за период» opens Operations over the span with its days on the chip', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth?from=2026-03-12&to=2026-06-04')
  await app.waitFor(`return document.querySelector('[data-chart-span-link]') !== null`, 'the link')
  await app.click('[data-chart-span-link]')
  await app.waitFor(`${ROUTE}.name === 'transactions'`, 'Operations')
  expect(await app.page.eval(`${ROUTE}.query.from`)).toBe('2026-03-12')
  expect(await app.page.eval(`${ROUTE}.query.to`)).toBe('2026-06-04')
})

test('picking a preset takes the span off', async ({ app }) => {
  await app.unlock()
  await app.at('/money/wealth?from=2026-03-01&to=2026-07-31')
  await app.waitFor(`return document.querySelector('[data-range="all"]') !== null`, 'the range switch')
  await app.click('[data-range="all"]')
  await app.waitFor(
    `${ROUTE}.query.range === 'all' && !document.querySelector('[data-chart-span-band]')`,
    'the preset alone',
  )
  expect(await app.page.eval(`${ROUTE}.query.from ?? null`)).toBe(null)
})
