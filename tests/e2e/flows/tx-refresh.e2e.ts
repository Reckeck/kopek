import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const ITEM = 'Refresh ЖКУ'

/** A home with one fixed item that is paid from a wallet; nothing is paid yet. */
const SETUP = `${CALL}
  const stores = await call('list_stores')
  const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
  const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived && !entry.parent_id)
  const item = await call('create_utility_item', { input: {
    name: '${ITEM}', active: true, kind: { static: { amount: '4200' } },
    currency: 'rub', property_id: property.id, store_id: wallet.id, category: 'utilities',
  } })
  return { propertyId: property.id, walletId: wallet.id, itemId: item.id }`

/** Pays the item for the bill month through the core and lets the screens see it (as the pay sheet does). */
const pay = (ids: Ids) => `${CALL}
  const { previousPeriodOf } = await import('/src/shared/lib/utility-period.ts')
  const { txId } = await import('/src/shared/lib/transactions/access.ts')
  const { invalidateVaultData } = await import('/src/shared/lib/vault-data.ts')
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await call('pay_utility_bill', { input: { property_id: '${ids.propertyId}', period: previousPeriodOf(new Date()),
    store_id: '${ids.walletId}', timestamp: null,
    lines: [{ item_id: '${ids.itemId}', amount: '4200', reading: null, reading_day: null, zone_readings: [] }] } })
  await invalidateVaultData(queryClient)
  const tx = (await call('list_transactions', {})).find((entry) => entry.payment?.meta.utility_item_id === '${ids.itemId}')
  return txId(tx)`

interface Ids {
  propertyId: string
  walletId: string
  itemId: string
}

const rowState = `const row = [...document.querySelectorAll('[data-utility-row]')].find((el) => el.textContent.includes('${ITEM}'))
  return row ? row.dataset.state : null`
const balanceText = `(document.querySelector('[data-account-balance]')?.textContent ?? '').replace(/\\s+/g, ' ').trim()`

const monthIs = (state: string) =>
  `${rowState.replace('row.dataset.state : null', `row.dataset.state === '${state}' : false`)}`

test('deleting a utility payment makes its month unpaid and moves the balance, without a reload', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const ids = await app.page.eval<Ids>(SETUP)

  await app.at(`/stores/${ids.walletId}`, { width: 1280 })
  await app.waitFor(`return ${balanceText} !== ''`, 'the balance')
  const before = await app.page.eval<string>(`return ${balanceText}`)

  await app.at(`/stores/${ids.propertyId}`, { width: 1280 })
  await app.waitFor(monthIs('due'), 'the unpaid month')
  const paymentId = await app.page.eval<string>(pay(ids))
  await app.waitFor(monthIs('paid'), 'the paid month')

  await app.at(`/stores/${ids.walletId}`, { width: 1280 })
  await app.waitFor(`return ${balanceText} !== ${JSON.stringify(before)}`, 'the balance after the payment')

  await app.at(`/money/operations?open=tx:${paymentId}`, { width: 1280 })
  await app.click('[data-tx-card-delete]')
  await app.waitFor(`return document.querySelector('[data-tx-card-delete]') === null`, 'the card to close')

  await app.at(`/stores/${ids.propertyId}`, { width: 1280 })
  await app.waitFor(monthIs('due'), 'the month unpaid again')
  await app.at(`/stores/${ids.walletId}`, { width: 1280 })
  await app.waitFor(`return ${balanceText} === ${JSON.stringify(before)}`, 'the balance back')
  expect(await app.page.eval<string>(`return ${balanceText}`)).toBe(before)
})
