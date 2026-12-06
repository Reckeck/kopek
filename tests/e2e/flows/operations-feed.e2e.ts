// Budget rework, W1: one operations feed on every page — it grows in place, narrows by its own filters, and a row
// opens the operation card in the host page's panel (a sheet on a phone). Nothing navigates away.
import { expect, test } from '../harness/app'

const FEED = '[data-home-card="recent"]'
const ROWS = `document.querySelectorAll('${FEED} [data-feed-row]').length`

test('the feed on Home grows in place and opens the card in the page panel', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  expect(await app.exists(`${FEED} a[href*="money/operations"]`)).toBe(false)

  await app.click(`${FEED} [data-feed-more]`)
  await app.waitFor(`return ${ROWS} > 5`, 'more rows in place')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')

  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(
    `return document.querySelector('[data-detail-panel][data-overlay="tx-card"]') !== null`,
    'the card in the panel',
  )
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-detail-panel]').length`)).toBe(1)
  expect(await app.exists('[role="dialog"]')).toBe(false)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')

  await app.click('[data-tx-card-close]')
  await app.waitFor(`return document.querySelector('[data-overlay="tx-card"]') === null`, 'the card closed')
  expect(await app.page.eval<number>(`return ${ROWS}`)).toBeGreaterThan(5)
})

test('the feed narrows by its own search and resets', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  await app.click(`${FEED} [data-feed-filter]`)
  await app.type(`${FEED} [data-feed-search]`, 'zzz-nothing-like-this')
  await app.waitFor(`return document.querySelector('${FEED} [data-feed-reset]') !== null`, 'nothing found')
  expect(await app.page.eval<string>(`return location.search`)).toBe('')
  await app.click(`${FEED} [data-feed-reset]`)
  await app.waitFor(`return ${ROWS} === 5`, 'the rows again')
})

test('on a phone the card is a sheet over the page', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await app.waitFor(`return ${ROWS} > 0`, 'the rows')
  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(`return document.querySelector('[role="dialog"] [data-entity-card^="tx:"]') !== null`, 'the sheet')
  expect(await app.exists('[data-detail-panel]')).toBe(false)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')
})
