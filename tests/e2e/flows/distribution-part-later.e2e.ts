// T113 (BQ8): a part of a distributed income can be moved later — its transfer is taken back and an item waits in
// «Нужно сделать» with «Перевёл / Позже / Не буду»; «Перевёл» books the transfer again, «Не буду» leaves the money.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A salary of 100 000 with 40 000 sent to savings, planned for today instead. */
async function plannedPart(app: App, tag: string): Promise<{ income: string; item: string }> {
  const ids = await app.page.eval<string>(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    const card = await bank('${tag} card')
    const savings = await bank('${tag} savings')
    const common = { timestamp: new Date().toISOString(), comment: '${tag} salary', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    const income = await call('add_transaction', { input: { type: 'topup', common, store_id: card.id, asset: ${RUB}, amount: '100000', fee: null,
      from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const rows = [{ kind: { sum: { amount: '40000' } }, target: { store: { id: savings.id } } }, { kind: 'remainder', target: 'none' }]
    await call('distribute_income', { input: { income: { source: 'stored', id: income.topup.meta.id }, rows } })
    const now = new Date()
    const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
    const item = await call('plan_distribution_part', { input: { income_id: income.topup.meta.id, part: 0, date: today } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return JSON.stringify({ income: income.topup.meta.id, item: item.id })`)
  return JSON.parse(ids)
}

const partStatus = (app: App, income: string) =>
  app.page.eval<string>(
    `${CALL} const tree = await call('get_income_distribution', { incomeId: '${income}' }); return tree.parts.map((entry) => entry.part.status + ':' + (entry.transfer ? 'tx' : '-')).join(',')`,
  )

async function answer(app: App, tag: string, button: string) {
  await app.at('/', { width: 390 })
  const find = `[...document.querySelectorAll('[data-home-expected]')].find((node) => node.textContent.includes('${tag} savings'))`
  await app.waitFor(
    `document.querySelector('[data-home-todo-more]')?.click(); return Boolean(${find})`,
    `the «${tag}» to-do`,
  )
  await app.page.eval(`${find}.querySelector('[${button}]').click(); return true`)
}

test('«Перевёл» books the planned part', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { income } = await plannedPart(app, 'T113a')
  expect(await partStatus(app, income)).toMatch(/^planned:-/)
  await answer(app, 'T113a', 'data-home-expected-settle')
  await app.waitFor(
    `${CALL} const tree = await call('get_income_distribution', { incomeId: '${income}' }); return tree.parts[0].part.status === 'done' && Boolean(tree.parts[0].transfer)`,
    'the part moved',
  )
})

test('«Не буду» leaves the money on the card', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { income, item } = await plannedPart(app, 'T113b')
  await answer(app, 'T113b', 'data-home-expected-skip')
  await app.waitFor(
    `${CALL} const all = await call('list_expected'); return all.find((entry) => entry.id === '${item}').state === 'cancelled'`,
    'cancelled',
  )
  expect(await partStatus(app, income)).toBe('done:-')
})
