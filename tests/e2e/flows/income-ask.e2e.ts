// BQ10 (boards Home — salary day, Salary arrived — other amount): a regular income whose rule asks waits on Home in
// «Нужно сделать»; «Да, разложить как обычно» books it with its transfers, «Пришла другая сумма» books the amount that
// came, «Нет» books nothing.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

/** A card, a deposit and a salary of 120 000 whose rule moves 20 000 to the deposit and asks; it has fired. */
async function askingSalary(app: App, tag: string): Promise<{ card: string; automation: string }> {
  const made = await app.page.eval<string>(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    const card = await bank('${tag} card')
    const deposit = await bank('${tag} deposit')
    const template = await call('create_operation_template', { input: { name: '${tag} salary', kind: 'income', store_id: card.id,
      asset: ${RUB}, amount: '120000', categories: ['salary'], comment: '',
      distribution: { rows: [{ kind: { sum: { amount: '20000' } }, target: { store: { id: deposit.id } } }, { kind: 'remainder', target: 'none' }],
        on_other_amount: 'ask' } } })
    const common = { timestamp: new Date().toISOString(), comment: '', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    const automation = await call('create_automation', { input: { name: '${tag} salary', active: true, schedule: { monthly: { day: 5 } },
      starts_at: new Date().toISOString(), operation_template_id: template.id,
      template: { type: 'topup', common, store_id: card.id, asset: ${RUB}, amount: '120000', fee: null, details: {}, from: null, parts: [] } } })
    await call('run_automation', { id: automation.id })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return JSON.stringify({ card: card.id, automation: automation.id })`)
  return JSON.parse(made)
}

const incomes = async (app: App, card: string) =>
  JSON.parse(
    await app.page.eval<string>(`${CALL}
      const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
      const all = await call('list_transactions', { filter: emptyTxFilter({ kinds: ['topup'] }) })
      return JSON.stringify(all.filter((tx) => tx.topup && tx.topup.store_id === '${card}' && tx.topup.amount !== '1').map((tx) => ({ amount: tx.topup.amount, parts: (tx.topup.distribution ?? []).length })))`),
  ) as { amount: string; parts: number }[]

async function cardOf(app: App, tag: string) {
  await app.at('/', { width: 390 })
  const card = `[data-income-ask]:has([data-income-ask-yes])`
  await app.waitFor(
    `document.querySelector('[data-home-todo-more]')?.click(); return [...document.querySelectorAll('[data-income-ask]')].some((node) => node.textContent.includes('${tag} salary'))`,
    `the «${tag}» card`,
  )
  return card
}

test('«Да, разложить как обычно» books the salary and its transfer', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { card } = await askingSalary(app, 'BQ10a')
  await cardOf(app, 'BQ10a')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-income-usual]')].some((node) => /20\\s000/.test(node.textContent))`,
    '«Как обычно»',
  )
  await app.page.eval(
    `[...document.querySelectorAll('[data-income-ask]')].find((node) => node.textContent.includes('BQ10a salary')).querySelector('[data-income-ask-yes]').click(); return true`,
  )
  await app.waitFor(
    `return ![...document.querySelectorAll('[data-income-ask]')].some((node) => node.textContent.includes('BQ10a salary'))`,
    'the card gone',
  )
  expect(await incomes(app, card)).toEqual([{ amount: '120000', parts: 2 }])
})

test('«Пришла другая сумма» books what came, smaller by the card remainder', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { card } = await askingSalary(app, 'BQ10b')
  await cardOf(app, 'BQ10b')
  await app.page.eval(
    `[...document.querySelectorAll('[data-income-ask]')].find((node) => node.textContent.includes('BQ10b salary')).querySelector('[data-income-ask-other]').click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-income-other]') !== null`, 'the other amount sheet')
  await app.type('#income-other-amount-input', '118500')
  await app.waitFor(
    `return /1\\s500/.test(document.querySelector('[data-income-difference]')?.textContent ?? '')`,
    'the difference',
  )
  expect(await app.exists('[data-income-mode]')).toBe(true)
  await app.click('[data-income-other-save]')
  await app.waitFor(`return document.querySelector('[data-income-other]') === null`, 'the sheet closed')
  expect(await incomes(app, card)).toEqual([{ amount: '118500', parts: 2 }])
})

test('«Нет» books nothing', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { card } = await askingSalary(app, 'BQ10c')
  await cardOf(app, 'BQ10c')
  await app.page.eval(
    `[...document.querySelectorAll('[data-income-ask]')].find((node) => node.textContent.includes('BQ10c salary')).querySelector('[data-income-ask-no]').click(); return true`,
  )
  await app.waitFor(
    `return ![...document.querySelectorAll('[data-income-ask]')].some((node) => node.textContent.includes('BQ10c salary'))`,
    'the card gone',
  )
  expect(await incomes(app, card)).toEqual([])
})
