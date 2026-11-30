// T86, T87, T89 (spec redesign-b B9, B10, B14): quick add of an income «Разложить по счетам» — «Пришло частями» saves one
// income with `parts`, a mismatch stops the save with the message; «Раскладываю сам» saves the income and its transfer
// in one `distribute_income`; switching the way after rows were typed asks first; a template rule that asks opens the
// distribution sheet over the stored income.
import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const OPEN = `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const DIALOG = '[data-overlay="quick-add"]'
const SHEET = '[data-overlay="quick-split"]'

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

/** Three bank accounts «<tag> Salary card», «<tag> Card», «<tag> Savings»; the first one's id. */
async function accounts(app: App, tag: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    const main = await bank('${tag} Salary card')
    await bank('${tag} Card')
    await bank('${tag} Savings')
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return main.id`)
}

async function quickIncome(app: App, storeId: string, amount: string) {
  await app.page.eval(
    `${OPEN} openQuickAdd({ kind: 'topup', category: 'salary', storeId: '${storeId}', amount: '${amount}' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-split-chip]') !== null`, 'the split chip')
}

async function pickStore(app: App, id: string, name: string) {
  await app.click(`${SHEET} #${id}`)
  const row = `[...document.querySelectorAll('[data-tree-row]:not([disabled])')].find((node) => node.textContent.includes('${name}'))`
  await app.waitFor(`return Boolean(${row})`, `the account ${name}`)
  await app.page.eval(`${row}.click(); return true`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
}

const saveQuick = (app: App) => app.page.eval(`document.getElementById('quick-add-form').requestSubmit(); return true`)
const incomes = (app: App, amount: string) =>
  app.page.eval<number>(
    `${CALL} return (await call('list_transactions')).filter((tx) => tx.topup && tx.topup.store_id && tx.topup.amount === '${amount}').length`,
  )
const badgeSays = (app: App, selector: string, text: RegExp) =>
  app.waitFor(
    `return ${text}.test(document.querySelector('${SHEET} ${selector}')?.textContent?.replace(/\\s+/g, ' ') ?? '')`,
    `the badge ${text}`,
  )

test('«Пришло частями»: 100 000 + 19 999 on 120 000 stops the save; 100 000 + 20 000 saves one income with parts', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const main = await accounts(app, 'T86q')
  await quickIncome(app, main, '120000')
  await app.click(`${DIALOG} [data-quick-split-chip]`)
  await app.click(`${SHEET} [data-quick-split-mode="parts"]`)
  await app.waitFor(`return document.querySelectorAll('${SHEET} [data-income-part]').length === 2`, 'two part rows')
  await app.type(`${SHEET} #income-part-amount-0`, '100000')
  await pickStore(app, 'income-part-store-1', 'T86q Card')
  await app.type(`${SHEET} #income-part-amount-1`, '19999')
  await badgeSays(app, '[data-income-parts-left]', /Осталось разложить 1\b/)
  await app.click(`${SHEET} [data-quick-split-done]`)
  await saveQuick(app)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-income-parts-error]') !== null`,
    'the sum message in the sheet',
  )
  expect(await incomes(app, '120000')).toBe(0)

  await app.click(`${SHEET} [data-income-parts-fill]`)
  await badgeSays(app, '[data-income-parts-left]', /Разложено полностью/)
  await app.click(`${SHEET} [data-quick-split-done]`)
  await app.waitFor(
    `return /Частями · 2/.test(document.querySelector('${DIALOG} [data-quick-split-chip]')?.textContent ?? '')`,
    'the chip says the parts',
  )
  await saveQuick(app)
  await app.waitFor(
    `${CALL} return (await call('list_transactions')).some((tx) => tx.topup?.amount === '120000' && tx.topup.parts?.length === 2 && tx.topup.parts[1].amount === '20000')`,
    'the income with two parts',
  )
})

test('«Раскладываю сам»: 30 000 to a card books the income and its linked transfer at once; a switch asks first', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const main = await accounts(app, 'T87q')
  await quickIncome(app, main, '100000')
  await app.click(`${DIALOG} [data-quick-split-chip]`)
  await app.click(`${SHEET} [data-quick-split-mode="distribute"]`)
  await pickStore(app, 'income-split-store-0', 'T87q Card')
  await app.type(`${SHEET} #income-split-amount-0`, '30000')
  await badgeSays(app, '[data-income-split-left]', /Осталось разложить 70 000/)

  // Switching to «Пришло частями» with a row typed asks; «Отмена» keeps the rows.
  await app.click(`${SHEET} [data-quick-split-mode="parts"]`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-split-switch"]') !== null`,
    'the switch confirm',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${SHEET} #income-split-amount-0') !== null`, 'the rows kept')

  await app.click(`${SHEET} [data-quick-split-done]`)
  await saveQuick(app)
  await app.waitFor(
    `${CALL} const all = await call('list_transactions')
     const income = all.find((tx) => tx.topup?.store_id === '${main}' && tx.topup.amount === '100000')
     return Boolean(income) && all.some((tx) => tx.transfer?.meta.income_ref === income.topup.meta.id && tx.transfer.amount === '30000')`,
    'the income and its linked transfer',
  )
})

test('a template whose rule asks: another sum saves the income whole and opens its distribution with the rule rows', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const main = await accounts(app, 'T89q')
  await app.page.eval(`${CALL}
    const card = (await call('list_stores')).find((store) => store.name === 'T89q Card')
    await call('create_operation_template', { input: { name: 'T89q Зарплата', kind: 'income', store_id: '${main}', asset: ${RUB}, amount: '100000',
      categories: ['salary'], comment: '', distribution: { on_other_amount: 'ask',
      rows: [{ kind: { sum: { amount: '20000' } }, target: { store: { id: card.id } } }, { kind: 'remainder', target: 'none' }] } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await quickIncome(app, main, '')
  await app.click(`${DIALOG} [data-template-chip="T89q Зарплата"]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-amount')?.value.replace(/\\D/g, '') === '100000'`,
    'the template amount',
  )
  await app.type(`${DIALOG} #quick-amount`, '90000')
  await saveQuick(app)
  const ASK = '[data-overlay="quick-split-ask"]'
  await app.waitFor(
    `return document.querySelector('${ASK} #income-split-amount-0')?.value.replace(/\\D/g, '') === '20000'`,
    'the ask sheet with the rule row',
  )
  await app.waitFor(
    `return /Осталось разложить 70 000/.test(document.querySelector('${ASK} [data-income-split-left]')?.textContent?.replace(/\\s+/g, ' ') ?? '')`,
    'the preview of the stored income',
  )
  await app.click(`${ASK} [data-quick-split-ask-save]`)
  await app.waitFor(
    `${CALL} const all = await call('list_transactions')
     const income = all.find((tx) => tx.topup?.store_id === '${main}' && tx.topup.amount === '90000')
     return Boolean(income) && all.some((tx) => tx.transfer?.meta.income_ref === income.topup.meta.id && tx.transfer.amount === '20000')`,
    'the stored income distributed by the rule',
  )
})

test('«Изменить» of a linked transfer: the sum, the kind and the accounts are locked with the reason', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const main = await accounts(app, 'T88q')
  await app.page.eval(`${CALL}
    const card = (await call('list_stores')).find((store) => store.name === 'T88q Card')
    const common = { timestamp: new Date().toISOString(), comment: 'T88q salary', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, no_period_rule: true }
    const transaction = { type: 'topup', common, store_id: '${main}', asset: ${RUB}, amount: '50000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } }
    const done = await call('distribute_income', { input: { income: { source: 'draft', transaction },
      rows: [{ kind: { sum: { amount: '10000' } }, target: { store: { id: card.id } } }, { kind: 'remainder', target: 'none' }] } })
    const { txEditRequest } = await import('/src/features/transaction-create/lib/quick-request.ts')
    ${OPEN} openQuickAdd(txEditRequest(done.transfers[0]))
    return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-linked]') !== null`, 'the linked reason')
  // The sum and the «Откуда» side sit in a disabled fieldset: the browser refuses them.
  const locked = await app.page.eval<boolean>(
    `return ['#quick-amount', '#quick-store', '#quick-to-store'].every((id) => document.querySelector('${DIALOG} ' + id)?.matches(':disabled'))`,
  )
  expect(locked).toBe(true)
  expect(
    await app.page.eval<string>(`return document.querySelector('${DIALOG} [data-quick-linked]').textContent`),
  ).toMatch(/Изменить раскладку/)
})
