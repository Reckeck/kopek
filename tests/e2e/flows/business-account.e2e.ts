// T128 (spec redesign-b v3.5, ADR 07, v35-q1; boards «Account — mark as business», «Account — business»): with the
// business taxes block on, an account's settings offer «Деловой счёт»; turning it on opens «Счёт · подробнее», and the
// card shows «деловой счёт» with what is free and what is set aside for taxes.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

test('«Деловой счёт»: the switch, the sheet, the band with the reserve', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T128 Точка', opening: { asset: ${RUB}, amount: '0' } } })
    const common = { timestamp: new Date().toISOString(), comment: 'T128 оплата', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null, tax: { income_kind: 'activity' } }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${RUB}, amount: '100000', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return store.id`)
  await app.at(`/stores/${id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-account-business]') !== null`, 'the business switch')
  expect(await app.exists('[data-business-badge]')).toBe(false)
  await app.click('#account-business')
  await app.waitFor(`return document.querySelector('[data-account-business-sheet]') !== null`, 'the details sheet')
  expect(await app.text('[data-account-business-sheet]')).toMatch(/держать здесь/)
  await app.screenshot('t128-business-sheet-390')
  await app.click('[data-account-business-done]')
  await app.waitFor(`return document.querySelector('[data-business-badge]') !== null`, 'the badge')
  await app.waitFor(`return document.querySelector('[data-business-reserve]') !== null`, 'the reserve line')
  expect(await app.text('[data-business-reserve]')).toMatch(/свободно 94\s000.*6\s000.*отложено на налоги/)
  expect(await app.exists('[data-account-1c]')).toBe(true)
  expect(await app.text('[data-business-free]')).toMatch(/94\s000/)
  expect(await app.text('[data-account-actions]')).toMatch(/Вывести на личные/)
  await app.screenshot('t128-business-card-390')

  // «Капитал»: the business account is a class of its own, «Деловые», first.
  await app.at('/capital', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-capital-class]') !== null`, 'the classes')
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-capital-class]').getAttribute('data-capital-class')`,
    ),
  ).toBe('business')
  expect(await app.text('[data-capital-class="business"]')).toMatch(/T128 Точка/)
})
