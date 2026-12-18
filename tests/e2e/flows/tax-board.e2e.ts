// T130 (spec redesign-b v3.5, v35-q11, ADR 07; boards «Tax board», «Report — taxes entry»): off, «Налоги» leads to
// Settings; on (УСН «Доходы»), the link under the taxes of Budget «Итоги» opens the board — the summary, the nearest deadlines, the quarters,
// «Как посчитано» and «Отложено на налоги» with the footnote.
import { expect, test } from '../harness/app'
import { reveal } from '../harness/review'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

test('«Налоги»: off leads to Settings; on, the board', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-taxes-off]') !== null`, 'the off state')

  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T130 Точка', opening: { asset: ${RUB}, amount: '0' } } })
    await call('set_store_business', { id: store.id, business: true })
    const year = new Date().getFullYear()
    const common = (month) => ({ timestamp: year + '-' + month + '-10T10:00:00Z', comment: 'T130', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } })
    for (const month of ['02', '05', '08']) await call('add_transaction', { input: { type: 'topup', common: common(month), store_id: store.id, asset: ${RUB},
      amount: '400000', fee: null, from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/review', { width: 390 })
  await reveal(app, '[data-review-taxes-board]', 'the Budget entry')
  await app.click('[data-review-taxes-board]')
  await app.waitFor(`return document.querySelector('[data-tax-hero]') !== null`, 'the board')
  expect(await app.text('[data-tax-hero]')).toMatch(/Налог и взносы за \d{4} год/)
  expect(await app.exists('[data-tax-deadlines]')).toBe(true)
  expect(await app.exists('[data-tax-period="4"]')).toBe(true)
  expect(await app.text('[data-tax-how="income"]')).toMatch(/1\s200\s000/)
  expect(await app.exists('[data-tax-set-aside] [data-tax-short]')).toBe(true)
  expect(await app.text('[data-tax-footnote]')).not.toMatch(/для примера/)
  await app.screenshot('t130-tax-board-390')
  await app.at('/money/taxes', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tax-hero]') !== null`, 'the board on a desktop')
  await app.screenshot('t130-tax-board-1280')
})

test('«Налоги» for НПД and УСН 15 (T131)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'npd' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-npd-limit]') !== null`, 'the НПД board')
  expect(await app.text('[data-tax-npd-limit]')).toMatch(/Лимит дохода/)
  await app.screenshot('t131-npd-390')
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income_expense' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.waitFor(`return document.querySelector('[data-tax-usn15-expenses]') !== null`, 'the УСН 15 board')
  expect(await app.exists('[data-tax-how="minimum"]')).toBe(true)
  await app.screenshot('t131-usn15-390')
})

test('«Налоги» for НПД: the 10 000 ₽ deduction and the receipts without a payer', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'npd' } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'НПД Точка', opening: { asset: ${RUB}, amount: '0' } } })
    await call('set_store_business', { id: store.id, business: true })
    const year = new Date().getFullYear()
    const common = { timestamp: year + '-01-10T10:00:00Z', comment: 'НПД', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB},
      amount: '34000', fee: null, from: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-npd-deduction]') !== null`, 'the deduction card')
  expect(await app.text('[data-tax-npd-deduction]')).toMatch(/Вычет НПД/)
  expect(await app.exists('[data-tax-npd-unmarked]')).toBe(true)
  await app.screenshot('npd-deduction-390')
})

test('«Сроки»: the deadlines by year, «Напоминать» (T131)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-deadlines] a') !== null`, 'the calendar link')
  await app.click('[data-tax-deadlines] a')
  await app.waitFor(`return document.querySelector('[data-tax-calendar-year]') !== null`, 'the calendar')
  expect(await app.exists('[data-tax-calendar-line="declaration"]')).toBe(true)
  expect(await app.exists('[data-tax-calendar-line="contributions_fixed"]')).toBe(true)
  await app.screenshot('t131-calendar-390')
})

test('«Резерв на налоги»: «Довнести» closes the shortfall (T132)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '1', extra_percent: '0', extra_threshold: '300000' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T132 Точка', opening: { asset: ${RUB}, amount: '0' } } })
    await call('set_store_business', { id: store.id, business: true })
    const common = { timestamp: new Date().toISOString(), comment: 'T132', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB}, amount: '500000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-set-aside] a') !== null`, 'the reserve link')
  await app.click('[data-tax-set-aside] a')
  await app.waitFor(`return document.querySelector('[data-tax-reserve-top-up]') !== null`, 'the shortfall')
  expect(await app.exists('[data-tax-reserve-raise]')).toBe(true)
  await app.screenshot('t132-reserve-390')
  await app.click('[data-tax-reserve-top-up]')
  await app.waitFor(`return document.querySelector('[data-tax-reserve-row="topped"]') !== null`, 'topped up')
  expect(await app.exists('[data-tax-reserve-top-up]')).toBe(false)
})

test('«Экспорт для налоговой»: КУДиР preview, files, history (T133)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income' } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T133 Точка', opening: { asset: ${RUB}, amount: '0' } } })
    await call('set_store_business', { id: store.id, business: true })
    const common = { timestamp: new Date().toISOString(), comment: 'T133', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB}, amount: '70000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-export-open]') !== null`, 'the export button')
  await app.click('[data-tax-export-open]')
  await app.click('[data-tax-export-kind="kudir"]')
  await app.waitFor(`return document.querySelector('[data-tax-export-preview="kudir"]') !== null`, 'the КУДиР preview')
  expect(await app.text('[data-tax-export-preview="kudir"]')).toMatch(/70\s000/)
  expect(await app.exists('[data-tax-export-warnings]')).toBe(true)
  await app.screenshot('t133-export-390')
  await app.click('[data-tax-export-save]')
  await app.waitFor(`return document.querySelector('[data-tax-export-done]') !== null`, 'the files done')
  await app.waitFor(`return document.querySelector('[data-tax-export-record="current"]') !== null`, 'the history')
  await app.click('[data-tax-export-kind="accountant"]')
  await app.waitFor(
    `return document.querySelector('[data-tax-export-format="pack"]') !== null`,
    'the ZIP for the accountant',
  )
  expect(await app.exists('[data-tax-export-1c]')).toBe(true)
})
