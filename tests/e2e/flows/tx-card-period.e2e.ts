// T82 (spec redesign-b, Operation detail): an expense spread over a year shows its 12 months in the card; «Изменить
// период» to one month shows what the months get, drops the spread and the card reads the new period.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const CARD = '[data-tx-card-period]'
const SHEET = '[data-overlay="tx-period"]'

/** Insurance paid on 10 February for the year 2026, spread evenly. */
async function insurance(app: App): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const [store] = await call('list_stores')
    const common = { timestamp: '2026-02-10T09:00:00Z', comment: 'T82 insurance', categories: ['insurance'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null,
      period: { kind: 'year', start: '2026-01-01', end: '2026-12-31' }, spread: { mode: 'even', shares: [] } }
    const tx = await call('add_transaction', { input: { type: 'payment', common, store_id: store.id, asset: ${RUB}, amount: '12000', fee: null,
      to: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } }).catch((err) => { throw new Error(JSON.stringify(err)) })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return tx.payment.meta.id`)
}

test('a year spread shows 12 months; «Изменить период» to one month drops it and shows the new period', async ({
  app,
}) => {
  await app.unlock()
  const id = await insurance(app)
  await app.at(`/money/operations?open=tx:${id}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('${CARD} [data-tx-card-spread-month]').length === 12`,
    '12 months',
  )
  expect(await app.text(`${CARD} [data-tx-card-period-label]`)).toBe('for 2026')

  await app.click(`${CARD} [data-tx-card-period-change]`)
  await app.waitFor(`return document.querySelector('${SHEET} [data-period-chip]') !== null`, 'the period sheet')
  await app.click(`${SHEET} [data-period-chip]`)
  await app.waitFor(`return document.querySelector('[data-period-preset="prev_month"]') !== null`, 'the presets')
  await app.click('[data-period-preset="prev_month"]')
  // January gets the whole sum, the other eleven months drop to nothing: twelve rows before → after.
  await app.waitFor(
    `return document.querySelectorAll('${SHEET} [data-tx-period-effect-month]').length === 12 && !document.querySelector('${SHEET} [data-spread-chip]')`,
    'the effect by month without a spread',
  )

  await app.click(`${SHEET} [data-tx-period-save]`)
  await app.waitFor(`return document.querySelector('${SHEET}') === null`, 'the sheet to close')
  await app.waitFor(
    `return document.querySelector('${CARD} [data-tx-card-period-label]')?.textContent?.trim() === 'for Jan'`,
    'the new period in the card',
  )
  expect(await app.exists(`${CARD} [data-tx-card-spread]`)).toBe(false)
  const stored = await app.page.eval<string>(
    `${CALL} const tx = (await call('list_transactions')).find((entry) => entry.payment?.meta.id === '${id}'); return JSON.stringify({ period: tx.payment.meta.period, spread: tx.payment.meta.spread ?? null })`,
  )
  expect(JSON.parse(stored)).toEqual({
    period: { kind: 'month', start: '2026-01-01', end: '2026-01-31' },
    spread: null,
  })
})
