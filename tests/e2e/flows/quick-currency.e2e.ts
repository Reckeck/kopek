// Owner Q71 (29.11): «Krugthai — Колин счёт» is a bank account with no money yet, and quick add wrote only in roubles.
// A bank account not bound to one currency takes any fiat, as cash does (Q3); a bound card keeps its own currency.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
// Q98: the amount's currency is a button inside the amount field.
const CURRENCY = `${DIALOG} button[data-money-currency]`
const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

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

async function openQuickAdd(app: App) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
}

/** The amount's suffix: the symbol of the currency it is written in. */
const suffix = (app: App) =>
  app.page.eval<string>(`return document.querySelector('${DIALOG} #quick-amount')?.parentElement?.textContent ?? ''`)

async function createBank(app: App, name: string): Promise<string> {
  await app.at('/capital')
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="card"]')
  await app.type('#new-account-name', name)
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new account page')
  return app.page.eval<string>(`return location.pathname.split('/').pop()`)
}

test('Q71: an empty bank account takes the amount in baht, and stays in baht', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const storeId = await createBank(app, 'Krugthai')
  await openQuickAdd(app)
  await app.click(`${DIALOG} [data-kind="topup"]`)
  // On the account's page quick add starts on it; an unbound bank account offers the currency button in the field.
  await app.waitFor(`return document.querySelector('${CURRENCY}') !== null`, 'the currency button')
  expect(await app.exists(`${DIALOG} [data-money-currency="THB"]`)).toBe(false)

  await app.click(CURRENCY)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  // The picker's search box has no id of its own: give it one to type into.
  await app.page.eval(
    `const box = document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]'); box.querySelector('input').id = 'q71-search'; return true`,
  )
  await app.type('#q71-search', 'thb')
  // A row reads «THB таиландский бат фиат» (a favourite starts with a hidden mark).
  await app.clickText('[role="option"]', 'thb\\s*таиланд')
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="THB"]') !== null`,
    'THB on the button',
  )
  expect(await suffix(app)).toContain('฿')

  await app.type('#quick-amount', '350')
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')

  // The operation is in baht: the account now holds THB, booked as a fiat asset.
  const positions = await app.page.eval<StorePosition[]>(
    `${IPC} return (await call('get_store_overview', { storeId: '${storeId}', includeChildren: false })).positions`,
  )
  expect(positions.map((position) => [position.asset.symbol, position.asset.chain, Number(position.quantity)])).toEqual(
    [['THB', 'fiat', 350]],
  )

  // The next operation on it starts in baht by itself.
  await openQuickAdd(app)
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="THB"]') !== null`,
    'THB by default',
  )
  expect(await suffix(app)).toContain('฿')
  await app.screenshot('q71-bank-thb')
})

test('Q71: a card bound to one currency opens in it; only an expense offers others', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  // A bank made with its first card (`create_bank_with_card`): the card is bound to baht.
  const card = await app.page.eval<string>(
    `${IPC}
     const input = { name: 'Bangkok Bank', kind: 'bank', color: '', note: '', parent_id: null, sub_type: null, binding: null,
       purpose: null, liability: null, contact_id: null, custody: null, property: null, secured_by: null, provider: null,
       margin: null, opening: null, card: { name: '', currency: 'thb' } }
     const bank = await call('create_store', { input })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     const tree = await call('get_store_tree')
     const flat = (nodes) => nodes.flatMap((node) => [node, ...flat(node.children)])
     return flat(tree).find((node) => node.store.parent_id === bank.id)?.store.id ?? ''`,
  )
  expect(card).not.toBe('')
  await app.at('/')
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts'); openQuickAdd({ storeId: '${card}' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-category') !== null`, 'the form')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('THB')`,
    'the card picked',
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-amount')?.parentElement?.textContent.includes('฿')`,
    'baht',
  )
  // An expense may name its price in another currency (card-fx D2), so the currency can be picked; the card's own stays.
  expect(await app.exists(`${DIALOG} [data-money-currency="THB"]`)).toBe(true)
  expect(await app.exists(`${DIALOG} #quick-charged`)).toBe(false)
  // An income has no such price: the card shows its one currency and offers nothing.
  await app.click(`${DIALOG} [data-kind="topup"]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-money-currency-fixed][data-money-currency="THB"]') !== null`,
    'the one currency of the card',
  )
  expect(await app.exists(CURRENCY)).toBe(false)
})

test('Q105: a transfer picks its currency in the amount field; the destination card refuses the others', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  // Cash with ₽ and ฿, and a card bound to roubles.
  const ids = await app.page.eval<{ cash: string; card: string }>(
    `${IPC}
     const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
     const base = { color: '', note: '', parent_id: null, sub_type: null, binding: null, purpose: null, liability: null,
       contact_id: null, custody: null, property: null, secured_by: null, provider: null, margin: null }
     const cash = await call('create_store', { input: { ...base, name: 'Cash Q105', kind: 'cash', opening: { asset: rub, amount: '5000' },
       card: null, currency: 'RUB' } })
     const { emptyQuickForm, quickFormToInput } = await import('/src/features/transaction-create/lib/quick-form.ts')
     const { fiatRef } = await import('/src/shared/lib/asset-ref.ts')
     const form = { ...emptyQuickForm('topup', cash.id), amount: '900', categories: ['salary'] }
     await call('add_transaction', { input: quickFormToInput(form, fiatRef('THB')) })
     const bank = await call('create_store', { input: { ...base, name: 'Bank Q105', kind: 'bank', opening: null,
       card: { name: '', currency: 'rub' } } })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     const tree = await call('get_store_tree')
     const flat = (nodes) => nodes.flatMap((node) => [node, ...flat(node.children)])
     return { cash: cash.id, card: flat(tree).find((node) => node.store.parent_id === bank.id)?.store.id ?? '' }`,
  )
  expect(ids.card).not.toBe('')
  await app.at('/')
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts');
     openQuickAdd({ kind: 'transfer', storeId: '${ids.cash}', toStoreId: '${ids.card}', assetCode: 'RUB' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the transfer')
  // No currency chips under the sides any more: one button inside the amount.
  expect(await app.exists(`${DIALOG} [data-quick-currency]`)).toBe(false)
  await app.waitFor(
    `return document.querySelector('${DIALOG} button[data-money-currency="RUB"]') !== null`,
    'RUB on the button',
  )
  await app.click(`${DIALOG} button[data-money-currency]`)
  await app.waitFor(`return document.querySelectorAll('[role="option"]').length >= 2`, 'the transfer currencies')
  const thb = await app.page.eval<{ disabled: boolean; text: string }>(
    `const row = [...document.querySelectorAll('[role="option"]')].find((option) => option.textContent.includes('thb'));
     return { disabled: row?.hasAttribute('data-disabled') ?? false, text: row?.textContent ?? '' }`,
  )
  expect(thb.disabled).toBe(true)
  expect(thb.text).toContain('Счёт зачисления — только RUB')
  await app.screenshot('q105-transfer-currency')
})
