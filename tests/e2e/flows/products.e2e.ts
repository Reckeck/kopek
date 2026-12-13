import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'

// purchase-items W2: the product directory — the name combobox of «Что купили», «Как в прошлый раз» and the one-tap
// chips, «Товары» of a budget category and the product's card from the search. The mock seeds Молоко 3,2%, Хлеб
// бородинский, Рис басмати, Кофе в зёрнах on the demo's grocery payments (in roubles) and «Сыр» as an old free title.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const NAME = (index: number) => `${DIALOG} #quick-item-name-${index}`
const PRICE = (index: number) => `${DIALOG} #quick-item-${index}`
type Theme = 'light' | 'dark'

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

/** Quick add on a rouble account with «Продукты» chosen: the lines are in roubles and the category has a history. */
async function openGroceries(app: App) {
  await app.page.eval(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
     await call('list_products')
     const cash = mockStores.find((store) => store.kind === 'cash' && !store.parent_id && !store.archived)
     openQuickAdd({ kind: 'payment', storeId: cash.id, assetCode: 'RUB', category: 'groceries' }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.querySelector('${NAME(0)}') !== null`, 'the first line')
}

async function save(app: App) {
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
}

const lastItems = (app: App) =>
  app.page.eval<PurchaseItem[]>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     return mockTransactions.filter((tx) => 'payment' in tx && tx.payment.meta.items?.length).at(-1).payment.meta.items`,
  )

async function suggestions(app: App, text: string) {
  await app.type(NAME(0), text)
  await app.waitFor(`return document.querySelector('[data-product-suggestions]') !== null`, 'the suggestions')
}

async function pickMilk(app: App, width: Width, theme: Theme) {
  await app.at('/', { width, theme })
  await openGroceries(app)
  await suggestions(app, 'мол')
  await app.waitFor(
    `return /Молоко 3,2%/.test(document.querySelector('[data-product-suggestion]')?.textContent ?? '')`,
    'Молоко first',
  )
  expect(await app.text('[data-product-suggestion]')).toMatch(/×\d+/)
  await app.screenshot(`products-combobox-${width}-${theme}`)
  if (width === 390) {
    const fits = await app.page.eval<boolean>(
      `const box = document.querySelector('[data-product-suggestions]').getBoundingClientRect()
       return box.left >= 0 && box.right <= window.innerWidth`,
    )
    expect(fits).toBe(true)
  }
  await app.press('Enter')
  await app.waitFor(`return document.querySelector('${NAME(0)}').value === 'Молоко 3,2%'`, 'the name picked')
  await app.waitFor(
    `return Number(document.querySelector('${PRICE(0)}').value.replace(/\\s/g, '')) > 0`,
    'the price filled',
  )
  await app.type(AMOUNT, '500')
  await save(app)
  const items = await lastItems(app)
  expect(items[0]?.title).toBe('Молоко 3,2%')
  expect(items[0]?.product_id).toBeTruthy()
}

test('«Как в прошлый раз» fills the lines of the last list, a chip adds a product', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'dark' })
  await openGroceries(app)
  const list = await app.page.eval<LastPurchaseList>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return call('get_last_purchase_list', { input: { category_id: 'groceries' } })`,
  )
  await app.click(`${DIALOG} [data-quick-items-last]`)
  await app.waitFor(
    `return document.querySelectorAll('${DIALOG} [data-quick-item]').length === ${list.items.length}`,
    'the last list',
  )
  expect(await app.value(NAME(0))).toBe(list.items[0]?.title)
  await app.screenshot('products-last-list-390-dark')
  const before = await app.page.eval<number>(`return document.querySelectorAll('${DIALOG} [data-quick-item]').length`)
  if (await app.exists(`${DIALOG} [data-quick-items-top]`)) {
    await app.click(`${DIALOG} [data-quick-items-top]`)
    await app.waitFor(
      `return document.querySelectorAll('${DIALOG} [data-quick-item]').length === ${before + 1}`,
      'a line from the chip',
    )
  }
})

test('1280 dark: «мол» picks Молоко, its last price fills the line, the line is saved with the product', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await pickMilk(app, 1280, 'dark')
})

test('390 dark: the list fits the phone and picks the same way', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await pickMilk(app, 390, 'dark')
})

test('«Создать» makes a new product and links the line', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openGroceries(app)
  await suggestions(app, 'Сметана 20%')
  await app.click('[data-product-create]')
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return (await call('list_products')).some((product) => product.name === 'Сметана 20%')`,
    'the product created',
  )
  await app.type(PRICE(0), '120')
  await app.type(AMOUNT, '120')
  await save(app)
  const [line] = await lastItems(app)
  expect(line?.title).toBe('Сметана 20%')
  expect(line?.product_id).toBeTruthy()
})

async function budgetCategory(app: App, width: Width, theme: Theme) {
  await app.at('/money/category/groceries', { width, theme })
  await app.waitFor(`return document.querySelector('[data-category-product-row]') !== null`, 'the «Товары» rows')
  expect(await app.text('[data-category-products]')).toMatch(/Молоко 3,2%/)
  await app.page.eval(
    `document.querySelector('[data-category-products]').scrollIntoView({ block: 'start' }); return true`,
  )
  await app.screenshot(`products-budget-${width}-${theme}`)
}

test('the budget category shows «Товары» with Молоко, a row opens the product', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await budgetCategory(app, 1280, 'light')
  await budgetCategory(app, 390, 'dark')
  await app.clickText('[data-category-product]', 'Молоко')
  await app.waitFor(
    `return document.querySelector('[data-product-card] [data-product-history]') !== null`,
    'the product',
  )
})

test('Ctrl+K finds Молоко and opens its card with the price history', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'dark' })
  await app.click('[data-command-palette-trigger]')
  await app.waitFor(`return document.querySelector('[data-command-palette]') !== null`, 'the palette')
  await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
  await app.page.send('Input.insertText', { text: 'Молоко' })
  await app.clickText('[data-command-palette] [data-entity]', 'Молоко')
  await app.waitFor(`return document.querySelector('[data-product-card] [data-product-point]') !== null`, 'the history')
  expect(await app.text('[data-product-card]')).toMatch(/Куплен/)
  await app.screenshot('products-sheet-390-dark')
})
