// T90 (spec redesign-b B8, Linked records): a salary for October split to savings — the savings account shows the
// transfer «из дохода «Зарплата» за окт», and the operations list folds it under the income behind «разложено на 1».
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A salary of 5 Nov for October on a card, 40 000 of it distributed to a savings account. */
async function splitSalary(app: App): Promise<{ income: string; savings: string; transfer: string }> {
  const ids = await app.page.eval<string>(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    const card = await bank('T90 Card')
    const savings = await bank('T90 Savings')
    const common = { timestamp: new Date().toISOString(), comment: 'T90 salary', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null,
      period: { kind: 'month', start: '2026-10-01', end: '2026-10-31' } }
    const income = await call('add_transaction', { input: { type: 'topup', common, store_id: card.id, asset: ${RUB}, amount: '100000', fee: null,
      from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const rows = [{ kind: { sum: { amount: '40000' } }, target: { store: { id: savings.id } } }, { kind: 'remainder', target: 'none' }]
    const done = await call('distribute_income', { input: { income: { source: 'stored', id: income.topup.meta.id }, rows } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return JSON.stringify({ income: income.topup.meta.id, savings: savings.id, transfer: done.transfers[0].transfer.meta.id })`)
  return JSON.parse(ids)
}

test('the savings account shows «из дохода «Зарплата» за окт»; the list folds the transfer under its income', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { income, savings, transfer } = await splitSalary(app)

  await app.at(`/stores/${savings}`, { width: 1280 })
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tx-linked-income]')].some((node) => node.textContent.includes('из дохода «Зарплата» за окт'))`,
    'the label on the savings account',
  )

  await app.at('/money/operations?q=T90', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-tx-row="${income}"] [data-tx-parts-toggle]') !== null`,
    'the marker',
  )
  expect(await app.text(`[data-tx-row="${income}"] [data-tx-parts-toggle]`)).toContain('1')
  expect(await app.exists(`[data-tx-row="${transfer}"]`)).toBe(false)
  await app.click(`[data-tx-row="${income}"] [data-tx-parts-toggle]`)
  await app.waitFor(
    `return document.querySelector('[data-tx-parts-toggle]')?.getAttribute('aria-expanded') === 'true'`,
    'the parts unfolded',
  )
})
