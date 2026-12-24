// T135 (spec redesign-b v3.5, v35-q6, ADR 07; boards «Home — taxes», «Home — tax deadline», «Tax payment done»): an
// entrepreneur's Home has «Налоги» with the nearest deadline; «Оплатил» saves an expense tagged with what it pays.
import { afterEach } from 'vitest'

import type { App } from '../harness/app'
import { connect, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const DIALOG = '[data-overlay="quick-add"]'

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

/**
 * The card's own deadline row with «Оплатил». A deadline within a week is a «Нужно сделать» card instead (the next
 * test), so on such a day «Позже» puts it back on the card: the test runs on any date.
 */
async function taxCard(app: App) {
  await app.waitFor(
    `return document.querySelector('[data-home-tax-paid], [data-home-tax-todo]') !== null`,
    'the taxes card',
  )
  if (await app.exists('[data-home-tax-todo]')) await app.click('[data-home-tax-todo-later]')
  await app.waitFor(`return document.querySelector('[data-home-tax-paid]') !== null`, 'the deadline on the taxes card')
}

test('Home «Налоги»: the nearest deadline and «Оплатил»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T135 Точка', opening: { asset: ${RUB}, amount: '200000' } } })
    await call('set_store_business', { id: store.id, business: true })
    const common = { timestamp: new Date().toISOString(), comment: 'T135 sort', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB}, amount: '15000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/', { width: 390 })
  await taxCard(app)
  expect(await app.exists('[data-home-tax-year]')).toBe(true)
  expect(await app.text('[data-home-tax-note]')).toMatch(/в сумму на сегодня не входят/)
  await app.waitFor(`return document.querySelector('[data-home-income-sort]') !== null`, 'the sorting question')
  await app.click('[data-home-income-sort-yes]')
  await app.waitFor(`return document.querySelector('[data-home-income-sort]') === null`, 'sorted')
  const kinds = await app.page.eval<string>(`${CALL}
    const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
    const all = await call('list_transactions', { filter: emptyTxFilter({ kinds: ['topup'] }) })
    return JSON.stringify(all.filter((tx) => tx.topup.meta.comment === 'T135 sort').map((tx) => tx.topup.meta.tax))`)
  expect(JSON.parse(kinds)).toEqual([{ income_kind: 'activity' }])
  await app.at('/money', { width: 390 })
  await app.waitFor(
    `return document.querySelector('[data-month-block="mandatory"] [data-mandatory-tax-row="contributions_fixed"]') !== null`,
    'the taxes among the mandatory payments',
  )
  await app.at('/', { width: 390 })
  await taxCard(app)
  await app.screenshot('t135-home-taxes-390')
  await app.click('[data-home-tax-paid]')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-add-submit]') !== null`, 'the quick add')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'saved')
  const tags = await app.page.eval<string>(`${CALL}
    const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
    const all = await call('list_transactions', { filter: emptyTxFilter({ kinds: ['payment'] }) })
    return JSON.stringify(all.map((tx) => tx.payment.meta.tax?.payment).filter(Boolean))`)
  expect(JSON.parse(tags).length).toBeGreaterThan(0)
})

test('a deadline within a week is a «Нужно сделать» card', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    const view = await call('get_tax_settings', { year: null })
    const soon = new Date(Date.now() + 3 * 86400000)
    // The first test paid this year's fixed contributions: the 1 % part is the one due.
    const values = { ...view.values, extra_due: { month: soon.getMonth() + 1, day: soon.getDate(), next_year: soon.getFullYear() > view.year } }
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' },
      year: { year: view.year, values, confirm: false } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T135 Todo', opening: { asset: ${RUB}, amount: '0' } } })
    await call('set_store_business', { id: store.id, business: true })
    const common = { timestamp: new Date().toISOString(), comment: 'T135 todo', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB}, amount: '500000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-home-tax-todo]') !== null`, 'the tax to-do')
  expect(await app.text('[data-home-tax-todo]')).toMatch(/Взносы 1 %.* до .*через 3 дня/s)
  await app.screenshot('t135-home-todo-390')
  await app.click('[data-home-tax-todo-later]')
  await app.waitFor(`return document.querySelector('[data-home-tax-todo]') === null`, 'postponed')
})
