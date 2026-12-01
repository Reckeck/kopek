// T134 (spec redesign-b v3.5, v35-q7, ADR 07; boards «Tax export — personal pack», «foreign accounts»): the export's
// «Личное» row opens the 3-НДФЛ pack; its «Зарубежные счета» shows each foreign account's movement in its currency,
// the report's due date and the account-opening notice draft.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const USD = `{ symbol: 'USD', name: 'USD', coingecko_id: null, chain: 'fiat', contract: null, quote: 'USD' }`

test('«3-НДФЛ · пакет» → «Зарубежные счета»: the movement and the notice draft', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      personal: { deposits: false, crypto: true, deductions: false, foreign_accounts: true },
      requisites: { name: 'ИП Орлов М. А.', full_name: 'Орлов Михаил Андреевич', inn: '770123456789', ogrnip: '', address: '' } } })
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T134 Wise', opening: { asset: ${USD}, amount: '0' } } })
    await call('set_store_country', { id: store.id, country: 'GE' })
    const last = new Date().getFullYear() - 1
    const common = { timestamp: last + '-06-10T10:00:00Z', comment: 'T134', categories: ['salary'], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    await call('add_transaction', { input: { type: 'topup', common, store_id: store.id, asset: ${USD}, amount: '3100', fee: null, from: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money/taxes/export', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tax-export-personal]') !== null`, 'the personal row')
  await app.click('[data-tax-export-personal]')
  await app.waitFor(`return document.querySelector('[data-tax-personal-crypto]') !== null`, 'the pack')
  expect(await app.exists('[data-tax-personal-no-rate]')).toBe(true)
  await app.click('[data-tax-personal-foreign]')
  await app.waitFor(`return document.querySelector('[data-tax-foreign-row="incoming"]') !== null`, 'the movement')
  expect(await app.text('[data-tax-foreign-row="incoming"]')).toMatch(/3\s100/)
  expect(await app.exists('[data-tax-foreign-due]')).toBe(true)
  expect(await app.text('[data-tax-foreign-draft]')).toMatch(/Орлов Михаил Андреевич, ИНН 770123456789/)
  await app.screenshot('t134-foreign-390')
})
