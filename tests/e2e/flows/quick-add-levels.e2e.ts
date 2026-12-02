import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

/**
 * Quick add by level (spec app-levels D2, D7): at the simple level a new operation has no advanced field in «Ещё», no
 * «За что», no cashback line, no «Сохранить и связать»; an operation being edited keeps the field it already holds;
 * the advanced level brings all of them back.
 */
const DIALOG = '[data-overlay="quick-add"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const DEMO = `${URL_OF}
  const { mockStores, mockTransactions } = await import(urlOf('shared/api/mock/demo.ts'));`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`
      ${URL_OF}
      const { quickAddOpen } = await import(urlOf('shared/lib/quick-add.ts'))
      quickAddOpen.value = false
      const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
      await useSettingsStore().updateVault({ ui_level: 'advanced', business_module_off: false, property_module_off: false })
      return true`)
  } finally {
    await app.close()
  }
})

async function setLevel(app: App, level: 'simple' | 'advanced') {
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault(${JSON.stringify({ ui_level: level, business_module_off: false, property_module_off: false })})
    return true`)
}

async function openNew(app: App) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
}

async function closeDialog(app: App) {
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the dialog to close')
}

/** Whether a field of «Ещё» is in the open sheet. */
async function moreHas(app: App, selector: string): Promise<boolean> {
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-more"]') !== null`, 'the sheet')
  const has = await app.page.eval<boolean>(`return document.querySelector('${selector}') !== null`)
  await app.clickText('[data-overlay="quick-more"] button', '^(Закрыть|Close)$')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-more"]') === null`, 'the sheet closed')
  return has
}

async function editWithReceipt(app: App): Promise<void> {
  await app.page.eval(`${DEMO} ${CALL}
    const card = mockStores.find((store) => store.name === 'Карта RUB')
    const common = { timestamp: new Date().toISOString(), comment: 'levels edit', categories: ['groceries'], flow_id: null,
      contact_id: null, price_usd: null, fx_override: null, price: null, price_currency: null,
      receipt: { amount: '1200', currency: 'thb' } }
    const tx = await call('add_transaction', { input: { type: 'payment', common, store_id: card.id, asset: ${RUB},
      amount: '36', fee: null, to: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { txEditRequest } = await import(urlOf('features/transaction-create/lib/quick-request.ts'))
    const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'))
    openQuickAdd(txEditRequest(mockTransactions.find((item) => item.payment?.meta.id === tx.payment.meta.id)))
    return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-edit]') !== null`, 'the edit form')
}

test('simple: Quick add has no advanced field; an edited receipt stays; advanced brings the fields back', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.page.eval(`${DEMO}
    for (const store of mockStores) store.cashback = { percent: '5', excluded_categories: [], delay_days: 30 }
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    await queryClient.invalidateQueries()
    return true`)

  await openNew(app)
  expect(await moreHas(app, '#quick-receipt')).toBe(true)
  expect(await moreHas(app, '#quick-fee')).toBe(true)
  expect(
    await app.page.eval<boolean>(`return document.querySelector('${DIALOG} [data-tour="quick-period"]') !== null`),
  ).toBe(true)
  await closeDialog(app)

  await setLevel(app, 'simple')
  await openNew(app)
  await app.type('#quick-amount', '36')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-more]') !== null`, 'the «Ещё» chip')
  expect(await moreHas(app, '#quick-receipt')).toBe(false)
  expect(await moreHas(app, '#quick-fee')).toBe(false)
  expect(await moreHas(app, '#quick-note')).toBe(true)
  expect(
    await app.page.eval<boolean>(`return document.querySelector('${DIALOG} [data-tour="quick-period"]') !== null`),
  ).toBe(false)
  // An account with a cashback rule keeps the chip at the simple level (D2); without a rule there is none.
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-cashback-chip]') !== null`,
    'the cashback chip of an account with a rule',
  )
  await app.page.eval(`${DEMO}
    for (const store of mockStores) delete store.cashback
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    await queryClient.invalidateQueries()
    return true`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-cashback-chip]') === null`,
    'no cashback chip without a rule',
  )
  await app.click('[data-quick-save-menu]')
  await app.waitFor(
    `return document.querySelector('[role="menuitem"], [role="dialog"] button') !== null`,
    'the save menu',
  )
  expect(await app.page.eval<boolean>(`return /связать/i.test(document.body.innerText)`)).toBe(false)
  await app.press('Escape')
  await closeDialog(app)

  await editWithReceipt(app)
  expect(await moreHas(app, '#quick-receipt')).toBe(true)
  expect(await moreHas(app, '#quick-fee')).toBe(false)
  await closeDialog(app)

  await setLevel(app, 'advanced')
  await openNew(app)
  expect(await moreHas(app, '#quick-receipt')).toBe(true)
  expect(
    await app.page.eval<boolean>(`return document.querySelector('${DIALOG} [data-tour="quick-period"]') !== null`),
  ).toBe(true)
})
