// Owner 07.12: «при сверке нельзя разбивать на несколько операций» — «Разложить по тратам» writes the shortfall as
// several spends, one per category.
import { type App, expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const DIALOG = '#reconcile'

/** A card holding 10 000 ₽, made through the core; its id. */
const card = `${IPC}
  const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
  const input = { name: 'Card split', kind: 'bank', color: '', note: '', parent_id: null, sub_type: null, binding: null,
    purpose: null, liability: null, contact_id: null, custody: null, property: null, secured_by: null, provider: null,
    margin: null, opening: { asset: rub, amount: '10000' }, card: null, currency: 'RUB' }
  const store = await call('create_store', { input })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return store.id`

/** Picks `label` in the category picker of the split's row `index`. */
async function pickCategory(app: App, index: number, label: string) {
  await app.page.eval(
    `document.querySelectorAll('[data-reconcile-split-row]')[${index}].querySelector('button').click(); return true`,
  )
  await app.clickText('[data-overlay="category-select"] [data-category-row]', `^${label}`)
  await app.waitFor(`return document.querySelector('[data-overlay="category-select"]') === null`, 'the picker closed')
}

/** The amount of the split's row `index`, without the digit grouping. */
const amount = async (app: App, index: number) =>
  (await app.value(`#reconcile-split-amount-${index}`)).replace(/\s/g, '')

test('«Разложить по тратам» writes the shortfall as spends by category', async ({ app }) => {
  await app.unlock()
  const store = await app.page.eval<string>(card)
  await app.at(`/stores/${store}`)
  await app.click('[data-account-reconcile]')
  await app.waitFor(`return document.querySelector('#reconcile-amount') !== null`, 'the reconcile dialog')
  // More money than the books say: nothing to lay out.
  await app.type('#reconcile-amount', '10500')
  await app.waitFor(`return document.querySelector('#reconcile-way-split')?.disabled === true`, 'the split disabled')

  await app.type('#reconcile-amount', '9000')
  await app.waitFor(`return document.querySelector('#reconcile-way-split')?.disabled === false`, 'the split enabled')
  await app.click('#reconcile-way-split')
  await app.waitFor(`return document.querySelectorAll('[data-reconcile-split-row]').length === 1`, 'one row')
  expect(await amount(app, 0)).toBe('1000')

  await app.click('[data-reconcile-split-add]')
  await app.waitFor(`return document.querySelectorAll('[data-reconcile-split-row]').length === 2`, 'two rows')
  await pickCategory(app, 0, 'Taxi')
  await pickCategory(app, 1, 'Sport')
  expect(await amount(app, 1)).toBe('500')

  // A typed amount stays, the other row takes what it leaves.
  await app.type('#reconcile-split-amount-0', '700')
  await app.waitFor(
    `return document.querySelector('#reconcile-split-amount-1')?.value.replace(/\\s/g, '') === '300'`,
    'the rest spread',
  )
  expect(await app.exists('[data-reconcile-split-rest]')).toBe(false)

  await app.click(`${DIALOG} [type="submit"]`)
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the dialog closed')
  const written = await app.page.eval<string[]>(
    `${IPC} const { txMeta } = await import('/src/shared/lib/transactions/access.ts')
     return (await call('list_transactions', {})).filter((tx) => 'payment' in tx && tx.payment.store_id === '${store}')
       .map((tx) => txMeta(tx).categories[0] + ':' + Number(tx.payment.amount)).sort()`,
  )
  expect(written).toEqual(['sport:300', 'taxi:700'])
  const balance = await app.page.eval<string>(
    `${IPC} const draft = await call('get_adjustment_draft', { input: { store_id: '${store}', at: null, replaces: null } })
     return String(Number(draft.lines[0].before))`,
  )
  expect(balance).toBe('9000')
})
