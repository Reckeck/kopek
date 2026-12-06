import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const ROW = '[data-tx-row]'
const COMMENT = 'T81 period taxi'

/** An expense paid on 3 November for October (spec redesign-b, operation row and «За период»). */
async function expenseForOctober(app: App) {
  await app.page.eval(`${CALL}
    const [store] = await call('list_stores')
    const common = { timestamp: '2026-11-03T09:00:00Z', comment: '${COMMENT}', categories: ['taxi'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null,
      period: { kind: 'month', start: '2026-10-01', end: '2026-10-31' } }
    await call('add_transaction', { input: { type: 'payment', common, store_id: store.id, asset: ${RUB}, amount: '700', fee: null,
      to: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
}

async function rows(app: App, query: string): Promise<number> {
  await app.at(`/money/operations?q=${encodeURIComponent(COMMENT)}&${query}`, { width: 1280 })
  await app.waitFor(
    `const { queryClient } = await import('/src/app/providers/query/index.ts')
     return queryClient.isFetching() === 0 && document.querySelector('[data-tour="section-content"]') !== null`,
    `the list for ${query}`,
  )
  return app.page.eval<number>(`return document.querySelectorAll('${ROW}').length`)
}

test('an expense of 3 November for October shows «за окт» and is found by «За период: октябрь» and by November dates', async ({
  app,
}) => {
  await app.unlock()
  await expenseForOctober(app)

  expect(await rows(app, 'pfrom=2026-10-01&pto=2026-10-31')).toBe(1)
  expect(await app.text(`${ROW} [data-tx-period]`)).toBe('for Oct')
  // The chip names a whole month relative to today when it can («Last month» on a run in November).
  expect(await app.page.eval<string>(`return document.body.textContent ?? ''`)).toMatch(
    /For period: (October 2026|Last month)/,
  )

  expect(await rows(app, 'from=2026-11-01&to=2026-11-30')).toBe(1)
  expect(await rows(app, 'from=2026-11-01&to=2026-11-30&pfrom=2026-10-01&pto=2026-10-31')).toBe(1)
  expect(await rows(app, 'pfrom=2026-11-01&pto=2026-11-30')).toBe(0)
  expect(await rows(app, 'from=2026-10-01&to=2026-10-31')).toBe(0)
})

test('the filter dialog has «За период» beside the money dates', async ({ app }) => {
  await app.unlock()
  await app.at('/money/operations?pfrom=2026-10-01&pto=2026-10-31', { width: 1280 })
  await app.click('[data-filter-more]')
  await app.waitFor(
    `return document.querySelector('[data-filter-for-period] [data-period-trigger]') !== null`,
    'the «За период» chip',
  )
  expect(await app.text('[data-filter-for-period] [data-period-trigger]')).toContain('For period: Oct 2026')
})
