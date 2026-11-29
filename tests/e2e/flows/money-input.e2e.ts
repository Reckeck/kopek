// Owner Q98 (29.11): the amount and its currency are one field; in a reconcile the currency button picks which of the
// account's currencies is checked.
import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const DIALOG = '#reconcile'

/** Cash holding 5000 ₽ and 12 500 ฿, made through the core; its id. */
const cashWithTwo = `${IPC}
  const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
  const input = { name: 'Cash Q98', kind: 'cash', color: '', note: '', parent_id: null, sub_type: null, binding: null,
    purpose: null, liability: null, contact_id: null, custody: null, property: null, secured_by: null, provider: null,
    margin: null, opening: { asset: rub, amount: '5000' }, card: null, currency: 'RUB' }
  const cash = await call('create_store', { input })
  const { emptyQuickForm, quickFormToInput } = await import('/src/features/transaction-create/lib/quick-form.ts')
  const { fiatRef } = await import('/src/shared/lib/asset-ref.ts')
  const form = { ...emptyQuickForm('topup', cash.id), amount: '12500', categories: ['salary'] }
  await call('add_transaction', { input: quickFormToInput(form, fiatRef('THB')) })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return cash.id`

test('Q98: a reconcile of cash with ₽ and ฿ switches to baht and writes the correction in baht', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const cash = await app.page.eval<string>(cashWithTwo)
  await app.at(`/stores/${cash}`)
  await app.waitFor(`return document.querySelector('[data-account-reconcile]') !== null`, 'the account page')
  await app.click('[data-account-reconcile]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency]') !== null`,
    'the currency button',
  )
  expect(await app.text('[data-reconcile-ledger]')).toContain('₽')

  await app.click(`${DIALOG} button[data-money-currency]`)
  await app.waitFor(`return document.querySelectorAll('[role="option"]').length >= 2`, 'the account currencies')
  // Only what the account holds is offered.
  expect(
    await app.page.eval<number>(`return document.querySelectorAll('[role="option"]:not([data-disabled])').length`),
  ).toBe(2)
  await app.clickText('[role="option"]', 'thb')
  await app.waitFor(
    `return document.querySelector('[data-reconcile-ledger]')?.textContent.includes('฿')`,
    'the baht balance',
  )
  expect((await app.text('[data-reconcile-ledger]')).replace(/\s/g, '')).toContain('12500')
  await app.screenshot('q98-reconcile-thb')

  await app.type('#reconcile-amount', '12000')
  await app.click('#reconcile-way-adjust')
  await app.click(`${DIALOG} [type="submit"]`)
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the dialog closed')
  const corrected = await app.page.eval<string[]>(
    `${IPC} return (await call('list_transactions', {})).filter((tx) => 'adjustment' in tx && tx.adjustment.store_id === '${cash}')
       .flatMap((tx) => tx.adjustment.lines.map((line) => line.asset.symbol + ':' + Number(line.after)))`,
  )
  expect(corrected).toEqual(['THB:12000'])
  // Other flows edit «the last correction» of the shared vault: this one is removed again.
  await app.page.eval(
    `${IPC} const { txId } = await import('/src/shared/lib/transactions/access.ts')
     for (const tx of (await call('list_transactions', {})).filter((tx) => 'adjustment' in tx && tx.adjustment.store_id === '${cash}'))
       await call('delete_transaction', { id: txId(tx) })
     return true`,
  )
})

test('Q98: a reconcile of a one-currency account shows the currency static', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const cash = await app.page.eval<string>(
    cashWithTwo
      .replace("'Cash Q98'", "'Cash Q98 one'")
      .replace(/const \{ emptyQuickForm[\s\S]*?fiatRef\('THB'\)\) \}\)\n/, ''),
  )
  await app.at(`/stores/${cash}`)
  await app.waitFor(`return document.querySelector('[data-account-reconcile]') !== null`, 'the account page')
  await app.click('[data-account-reconcile]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-money-currency-fixed]') !== null`,
    'the static currency',
  )
  expect(await app.exists(`${DIALOG} button[data-money-currency]`)).toBe(false)
})
