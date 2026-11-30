// T129 and T128's quick add part (spec redesign-b v3.5, ADR 07; boards «Quick add — business income / expense»,
// «withdrawal to personal»): on a business account an income names its quarter and the reserve, its kind is a chip and
// is saved; an expense is «Деловая» and × makes it personal; a transfer to a personal account is «Вывод на личные».
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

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

async function seed(app: App, tag: string): Promise<{ business: string; card: string }> {
  return JSON.parse(
    await app.page.eval<string>(`${CALL}
      await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
        reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
      const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1000' } } })
      const business = await bank('${tag} Точка')
      const card = await bank('${tag} Сбер')
      await call('set_store_business', { id: business.id, business: true })
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return JSON.stringify({ business: business.id, card: card.id })`),
  )
}

async function open(app: App, request: string) {
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts'); openQuickAdd(${request}); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-chips]') !== null`, 'the quick add')
}

test('a business income: the quarter and the reserve, the kind chip is saved', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { business } = await seed(app, 'T129 in')
  await app.at('/', { width: 390 })
  await open(app, `{ kind: 'topup', storeId: '${business}', amount: '80000', category: 'salary' }`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-business-note="income"]') !== null`,
    'the income line',
  )
  expect(await app.text(`${DIALOG} [data-quick-business-note="income"]`)).toMatch(
    /Доход ИП · [IV]+ квартал · отложим 4\s800/,
  )
  expect(await app.exists(`${DIALOG} [data-quick-business-chip]`)).toBe(false)
  await app.click(`${DIALOG} [data-quick-income-kind="activity"]`)
  await app.screenshot('t129-business-income-390')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'saved')
  const kinds = await app.page.eval<string>(`${CALL}
    const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
    const all = await call('list_transactions', { filter: emptyTxFilter({ kinds: ['topup'] }) })
    return JSON.stringify(all.filter((tx) => tx.topup.store_id === '${business}').map((tx) => tx.topup.meta.tax))`)
  expect(JSON.parse(kinds)).toContainEqual({ income_kind: 'activity' })
})

test('a business expense is «Деловая», × makes it personal; a transfer to a card is «Вывод на личные»', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { business, card } = await seed(app, 'T129 out')
  await app.at('/', { width: 1280 })
  await open(app, `{ kind: 'payment', storeId: '${business}', amount: '2400' }`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-business-chip="on"]') !== null`,
    'the lit chip',
  )
  await app.click(`${DIALOG} [data-quick-business-clear]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-business-chip="off"]') !== null`,
    'personal now',
  )
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'closed')
  await open(app, `{ kind: 'transfer', storeId: '${business}', toStoreId: '${card}', amount: '70000' }`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-business-note="withdrawal"]') !== null`,
    'the withdrawal line',
  )
  expect(await app.text(`${DIALOG} [data-quick-business-note="withdrawal"]`)).toMatch(/Вывод на личные/)
})

test('«Изменить» of a business income keeps its kind; «Отменить» too', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { business } = await seed(app, 'T129 edit')
  await app.at('/', { width: 1280 })
  const id = await app.page.eval<string>(`${CALL}
    const common = { timestamp: new Date().toISOString(), comment: 'T129 edit', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    const tx = await call('add_transaction', { input: { type: 'topup', common, store_id: '${business}', asset: ${RUB}, amount: '5000',
      fee: null, from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    return tx.topup.meta.id`)
  const stored = `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts');
    const tx = mockTransactions.find((item) => item.topup?.meta.id === '${id}')`
  await app.page.eval(`${stored}
    const { txEditRequest } = await import('/src/features/transaction-create/lib/quick-request.ts')
    const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
    openQuickAdd(txEditRequest(tx))
    return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-note') !== null`, 'the edit form')
  await app.type(`${DIALOG} #quick-note`, 'новая заметка')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'saved')
  const after = () =>
    app.page.eval<string>(`${stored}; return JSON.stringify([tx.topup.meta.comment, tx.topup.meta.tax])`)
  expect(JSON.parse(await after())).toEqual(['новая заметка', { income_kind: 'activity' }])
  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(`${stored}; return tx.topup.meta.comment === 'T129 edit'`, 'the note back')
  expect(JSON.parse(await after())).toEqual(['T129 edit', { income_kind: 'activity' }])
})
