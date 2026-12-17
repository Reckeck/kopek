import { expect, test } from '../harness/app'

const CLEAR_KEY = `const { call } = await import('/src/shared/api/ipc.ts');
  const wallet = (await call('list_stores')).find((store) => store.kind === 'exchange' && !store.parent_id)
  await call('clear_exchange_key', { input: { store_id: wallet.id } })
  return true`
const KEY_DIALOG = `document.querySelector('[data-overlay="exchange-key"]')`

/** «Новый счёт» with the crypto module on: «Биржа» and «Адрес в сети» are live rows that open their connect flows. */
test('«Адрес в сети» opens the address dialog (390)', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/capital', { width: 390 })
  await app.click('[data-new-account]')
  await app.waitFor(`return document.querySelector('[data-new-account-kind="address"]') !== null`, 'the address row')
  expect(
    await app.page.eval<boolean>(`return document.querySelector('[data-new-account-kind="address"]').disabled`),
  ).toBe(false)
  await app.click('[data-new-account-kind="address"]')
  await app.waitFor(`return document.querySelector('#crypto-address') !== null`, 'the address dialog')
  expect(await app.page.eval<string>(`return location.search`)).not.toContain('connect')
  await app.screenshot('new-account-address-390')
})

test('«Биржа» makes the exchange and opens its key dialog (390)', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.page.eval(CLEAR_KEY)
  await app.at('/capital', { width: 390 })
  await app.click('[data-new-account]')
  await app.waitFor(`return document.querySelector('[data-new-account-kind="exchange"]') !== null`, 'the exchange row')
  expect(
    await app.page.eval<boolean>(`return document.querySelector('[data-new-account-kind="exchange"]').disabled`),
  ).toBe(false)
  await app.click('[data-new-account-kind="exchange"]')
  await app.type('#new-account-name', 'Bybit main')
  await app.click('[data-new-account-save]')
  await app.waitFor(`return !!${KEY_DIALOG}`, 'the key dialog')
  expect(await app.page.eval<string>(`return location.search`)).not.toContain('connect')
  await app.screenshot('new-account-exchange-390')
})
