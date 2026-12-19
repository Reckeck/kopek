// Owner Q100 (29.11): «Добавь жилью флаг: Аренда? Если да, то некоторые поля должны скрываться» and «Другое разве
// должно иметь адрес?». A rented flat has no purchase fields, its card reads «Аренда» and Capital does not grow;
// «Другое» has no address field.
import { expect, test, type App } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

async function openPropertyForm(app: App, width: 1280 | 390) {
  await app.at('/capital', { width })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
}

/** Every top-level account's value in the base currency, summed. */
async function capital(app: App) {
  return app.page.eval<number>(`${IPC}
    return (await call('get_store_tree')).reduce((sum, node) => sum + Number(node.subtree_base), 0)`)
}

test('a rented flat has no purchase fields, its card reads «Аренда», Capital stays', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const before = await capital(app)
  await openPropertyForm(app, 1280)
  await app.click('[data-property-kind="flat"]')
  await app.type('#new-account-name', 'Q100 rent')
  expect(await app.exists('#new-property-purchase-price')).toBe(true)
  await app.type('#new-property-purchase-price', '1000000')
  await app.click('[data-property-rented] [role="switch"]')
  await app.waitFor(`return document.querySelector('#new-property-purchase-price') === null`, 'the price hidden')
  expect(await app.exists('#new-property-purchased-at')).toBe(false)
  expect(await app.exists('[data-new-property-purchase]')).toBe(false)
  // Owner 07.12: the rent block asks the home's facts too — no second «Валюта» row, no second pay day.
  expect(await app.exists('[data-new-property-currency]')).toBe(false)
  expect(await app.exists('#new-property-pay-day')).toBe(false)
  expect(await app.exists('#new-property-contract-from')).toBe(true)
  // Rent entered once (owner 05.12): the amount and its day are required, saving without them stops under the field.
  await app.click('[data-new-account-save]')
  await app.waitFor(
    `return document.querySelector('#new-property-rent[aria-invalid="true"]') !== null`,
    'the rent error',
  )
  await app.type('#new-property-rent', '45000')
  await app.click('#new-property-rent-day')
  await app.click('[data-day-grid] [data-day="31"]')
  // W2: «Залог уже внесён» appears under a typed deposit; a contract that began before today switches it on.
  expect(await app.exists('[data-rent-deposit-settled]')).toBe(false)
  await app.type('#new-property-deposit', '90000')
  await app.waitFor(`return document.querySelector('[data-rent-deposit-settled]') !== null`, 'the settled switch')
  expect(await app.exists('[data-rent-deposit-settled] [role="switch"][data-state="unchecked"]')).toBe(true)
  await app.click('[data-rent-deposit-settled] [role="switch"]')
  await app.screenshot('q100-create-rented-1280')
  await app.click('[data-new-account-save]')
  // No «что дальше» step for a rented home: its page opens at once.
  await app.waitFor(
    `return document.querySelector('[data-rent-card] [data-rent-row="contract"]') !== null`,
    'the page with the rent card',
  )
  expect(await app.exists('[data-new-property-next]')).toBe(false)

  const store = await app.page.eval<Store>(
    `${IPC} return (await call('list_stores')).find((row) => row.name === 'Q100 rent')`,
  )
  expect(store.property?.rented).toBe(true)
  expect(store.property?.purchase_price ?? null).toBeNull()
  expect(store.property?.utilities_pay_day).toBe(31)
  expect(await capital(app)).toBeCloseTo(before, 2)
  const rent = await app.page.eval<UtilityItem>(
    `${IPC} return (await call('list_utility_items')).find((row) => row.property_id === ${JSON.stringify(store.id)})`,
  )
  expect(rent.kind).toMatchObject({
    housing: { amount: '45000', due_day: 31, deposit: '90000', deposit_settled: true },
  })
  expect(rent.currency).toBe(store.property?.currency)

  await app.at(`/stores/${store.id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-rent-row="contract"]') !== null`, 'the rent card')
  expect(await app.exists('[data-property-row="purchase"]')).toBe(false)
  // One card: no «Объект», no company callout, no «Указать срок договора» link.
  expect(await app.exists('[data-account-property]')).toBe(false)
  expect(await app.exists('[data-rent-company-offer]')).toBe(false)
  expect(await app.exists('[data-contract-set]')).toBe(false)
  await app.page.eval(`document.querySelector('[data-rent-row="contract"]').scrollIntoView({ block: 'center' })`)
  await app.screenshot('q100-card-rented-1280')
  await app.at(`/stores/${store.id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-rent-row="contract"]') !== null`, 'the rent card (phone)')
  await app.page.eval(`document.querySelector('[data-rent-row="contract"]').scrollIntoView({ block: 'center' })`)
  await app.screenshot('q100-card-rented-390')
  // D4 (owner 07.12, supersedes Q100b here): the header reads the rent a month, not «Аренда» and not «0 ₽».
  await app.at(`/stores/${store.id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-rent-figure]') !== null`, 'the rent figure')
  const figure = await app.page.eval<string>(
    `return document.querySelector('[data-account-balance] .figure').textContent`,
  )
  expect(figure.replace(/\s+/g, ' ')).toMatch(/45 000.*мес/)
  expect(await app.exists('[data-account-figure-label]')).toBe(false)
  expect(await app.text('[data-rent-row="deposit"]')).toContain('внесён')
  // Not an asset, only the deposit on its account: a balance history would be a flat line, so there is none.
  const views = await app.page.eval<string>(`return document.querySelector('[data-tour="wallet-views"]').textContent`)
  expect(views).toContain('Выписка')
  expect(views).not.toContain('История остатка')
  // Owner 18.12, every fact once: the sum a month is the header figure and the month block's rent line, not a card row.
  expect(await app.exists('[data-rent-row="amount"]')).toBe(false)
  await app.waitFor(`return document.querySelector('[data-rent-month-row]') !== null`, 'the rent line of the month')
  expect((await app.text('[data-rent-month-row]')).replace(/\s+/g, ' ')).toMatch(/45 000/)
  await app.screenshot('q100b-card-rent-item-1280')
  // The terms stay editable: any card row opens the one rent dialog, filled.
  await app.click('[data-rent-row="contract"]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] [data-rent-dialog]') !== null && !location.search.includes('item=new')`,
    'the rent dialog opened',
  )
  expect(Number((await app.value('#rent-rent')).replace(/\s/g, ''))).toBe(45000)
  // The rent has one form: no kind tabs to turn it into a meter.
  expect(await app.exists('[data-overlay="utility"] [data-utility-item]')).toBe(false)
})

test('«Другое» has no address field', async ({ app }) => {
  await app.unlock()
  await openPropertyForm(app, 1280)
  await app.click('[data-property-kind="other"]')
  await app.waitFor(`return document.querySelector('#new-property-address') === null`, 'no address')
  expect(await app.exists('[data-property-rented]')).toBe(false)
  expect(await app.exists('#new-property-purchase-price')).toBe(true)
  await app.screenshot('q100-create-other-1280')
  await app.click('[data-property-kind="land"]')
  await app.waitFor(`return document.querySelector('#new-property-address') !== null`, 'land keeps the address')
  expect(await app.exists('[data-property-rented]')).toBe(false)
})

// Owner 07.12: «Пусть залог автоматически считается внесенным после первой оплаты».
test('the first rent payment carries the deposit, then the deposit reads as paid', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await openPropertyForm(app, 1280)
  await app.click('[data-property-kind="flat"]')
  await app.type('#new-account-name', 'Deposit home')
  await app.click('[data-property-rented] [role="switch"]')
  await app.type('#new-property-rent', '30000')
  await app.click('#new-property-rent-day')
  await app.click('[data-day-grid] [data-day="31"]')
  await app.type('#new-property-deposit', '30000')
  await app.waitFor(`return document.querySelector('[data-rent-deposit-settled]') !== null`, 'the settled switch')
  await app.click('[data-new-account-save]')
  await app.waitFor(
    `return document.querySelector('[data-rent-card] [data-rent-row="contract"]') !== null`,
    'the rent card',
  )
  expect(await app.text('[data-rent-row="deposit"]')).not.toContain('внесён')
  // Paid from a wallet: the home itself holds no money.
  await app.page.eval(`${IPC}
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    const wallet = (await call('list_stores')).find((row) => row.kind !== 'property' && !row.archived && !row.parent_id)
    const home = (await call('list_stores')).find((row) => row.name === 'Deposit home')
    const { id, ...item } = (await call('list_utility_items')).find((row) => row.property_id === home.id)
    await call('update_utility_item', { input: { id, item: { ...item, store_id: wallet.id }, rates_from: null } })
    await queryClient.invalidateQueries()
    return true`)

  await app.waitFor(
    `return document.querySelector('[data-property-utilities] [data-utility-pay]') !== null`,
    'the month pay',
  )
  await app.click('[data-property-utilities] [data-utility-pay]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility-month"] [data-month-pay]') !== null`,
    'the month sheet',
  )
  const rentAmount = `[data-overlay="utility-month"] [data-month-row] input[aria-label^="Сумма"]`
  await app.waitFor(`return document.querySelector('${rentAmount}') !== null`, 'the rent line')
  expect((await app.value(rentAmount)).replace(/\s/g, '')).toBe('60000')
  await app.click('[data-overlay="utility-month"] [data-month-pay]')
  await app.waitFor(
    `return document.querySelector('[data-rent-row="deposit"] [data-rent-deposit-paid]') !== null`,
    'the deposit read as paid',
  )
})
