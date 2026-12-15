import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { URL_OF } from '../harness/in-page'

// purchase-items W2: the product directory — the name combobox of «Что купили», «Как в прошлый раз» and the one-tap
// chips, «Товары» of a budget category and the product's card from the search. The mock seeds Молоко 3,2%, Хлеб
// бородинский, Рис басмати, Кофе в зёрнах on the demo's grocery payments (in roubles) and «Сыр» as an old free title.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
/** A line of the operation card that links to its product. */
const CARD_PRODUCT = '[data-tx-card-item] a[data-entity^="product:"]'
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
  await openForm(app, 'groceries')
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.querySelector('${NAME(0)}') !== null`, 'the first line')
}

async function openForm(app: App, category?: string) {
  await app.page.eval(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
     await call('list_products')
     const cash = mockStores.find((store) => store.kind === 'cash' && !store.parent_id && !store.archived)
     openQuickAdd({ kind: 'payment', storeId: cash.id, assetCode: 'RUB', category: ${JSON.stringify(category)} }); return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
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

test('«Как в прошлый раз» beside the closed chip opens the lines filled and moves nothing when it appears', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  for (const width of [1280, 390] as const) {
    await app.at('/', { width, theme: 'light' })
    await openForm(app)
    const places = () =>
      app.page.eval<string>(
        `return JSON.stringify([...document.querySelectorAll('${DIALOG} [data-quick-chips] button, ${DIALOG} [data-amount-pad]')].map((el) => {
           const box = el.getBoundingClientRect(); return [box.x, box.y, box.width, box.height].map(Math.round) }))`,
      )
    expect(await app.exists(`${DIALOG} [data-quick-items-chip-last]`)).toBe(false)
    const before = await places()
    await app.clickText(`${DIALOG} button[aria-pressed]`, 'Продукты')
    await app.waitFor(
      `return document.querySelector('${DIALOG} [data-quick-items-chip-last]:not([disabled])') !== null`,
      'the chip of the last list',
    )
    expect(await places()).toBe(before)
    await app.screenshot(`products-closed-chips-${width}-light`)
    const heights = await app.page.eval<number[]>(
      `return [...document.querySelectorAll('${DIALOG} [data-quick-chips] button')].map((el) => Math.round(el.getBoundingClientRect().height))`,
    )
    expect(new Set(heights)).toEqual(new Set([40]))
    await app.click(`${DIALOG} [data-quick-items-chip-last]`)
    const list = await app.page.eval<LastPurchaseList>(
      `const { call } = await import('/src/shared/api/ipc.ts')
       return call('get_last_purchase_list', { input: { category_id: 'groceries' } })`,
    )
    await app.waitFor(
      `return document.querySelectorAll('${DIALOG} [data-quick-item]').length === ${list.items.length}`,
      'the lines of the last list',
    )
    expect(await app.value(NAME(0))).toBe(list.items[0]?.title)
    expect(Number((await app.value(PRICE(0))).replace(/\s/g, ''))).toBe(Number(list.items[0]?.price))
    expect(await app.exists(`${DIALOG} [data-quick-items-last][disabled]`)).toBe(true)
    await app.screenshot(`products-filled-${width}-light`)
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
    await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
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

/** Every answer of the mock started from now on takes this long (`null` — at once, as usual). */
const slowAnswers = (app: App, ms: number | null) =>
  app.page.eval(`window.__mockLatency = ${ms === null ? 'undefined' : ms}; return true`)
const rowNames = (app: App) =>
  app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-product-suggestion]')].map((row) => row.querySelector('span span').textContent.trim())`,
  )
const productNames = (app: App) =>
  app.page.eval<string[]>(
    `${URL_OF}
     const { mockProducts } = await import(urlOf('shared/api/mock/products.ts')); return mockProducts.map((product) => product.name)`,
  )
const listHeight = (app: App) =>
  app.page.eval<number>(
    `return Math.round(document.querySelector('[data-product-suggestions]')?.getBoundingClientRect().height ?? 0)`,
  )

test('a slow answer: only matching rows stay, no «Создать», the list keeps its height, Enter makes no product', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openGroceries(app)
  await suggestions(app, 'о')
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, 'the answer to «о»')
  expect(await rowNames(app)).toContain('Хлеб бородинский')
  const products = await productNames(app)
  const height = await listHeight(app)
  await slowAnswers(app, 4000)
  try {
    await app.type(NAME(0), 'моло')
    await app.waitFor(`return document.querySelector('[data-product-searching]') !== null`, 'the answer on its way')
    expect(await rowNames(app)).toEqual(['Молоко 3,2%'])
    expect(await app.exists('[data-product-create]')).toBe(false)
    expect(await app.exists('[data-product-searching]')).toBe(true)
    expect(await listHeight(app)).toBe(height)
    await app.screenshot('products-slow-answer-1280')

    // Nothing of the old rows matches: Enter adds a line, it neither picks an old row nor creates.
    await app.type(NAME(0), 'Сметана 15%')
    await app.waitFor(`return document.querySelector('[data-product-suggestion]') === null`, 'the old rows gone')
    expect(await app.exists('[data-product-create]')).toBe(false)
    await app.press('Enter')
    await app.waitFor(`return document.querySelector('${NAME(1)}') !== null`, 'Enter adds a line')
    expect(await app.value(NAME(0))).toBe('Сметана 15%')
    expect(await productNames(app)).toEqual(products)
  } finally {
    await slowAnswers(app, null)
  }
  await app.type(NAME(0), 'моло')
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, '«Создать» with the answer')
  expect(await app.exists('[data-product-searching]')).toBe(false)
  expect(await rowNames(app)).toEqual(['Молоко 3,2%'])
})

test('a phone gives the name its own row; the keypad and the save stay in view with two lines', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  for (const [width, height] of [
    [390, 844],
    [360, 740],
  ] as const) {
    await app.at('/', { width: 390, theme: 'light' })
    await app.page.viewport(width, height, true)
    await openGroceries(app)
    await suggestions(app, 'рис')
    await app.clickText('[data-product-suggestion]', 'Рис басмати')
    await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-item-quantity]') !== null`, 'the quantity')
    await app.click(`${DIALOG} [data-quick-item-add]`)
    await app.waitFor(`return document.activeElement?.id === 'quick-item-1'`, 'the second price focused')
    const seen = await app.page.eval<{
      line: number
      name: number[]
      row: number[][]
      heights: number[]
      pad: number[]
      save: number[]
      active: number[]
      sideways: boolean
    }>(
      `const box = (el) => { const rect = el.getBoundingClientRect(); return [rect.left, rect.top, rect.right, rect.bottom].map(Math.round) }
       const line = document.querySelector('${DIALOG} [data-quick-item]')
       const controls = [...line.querySelectorAll('input[data-quick-item-quantity], [data-money-input], [data-quick-item-remove]')]
       return {
         line: Math.round(line.getBoundingClientRect().width),
         name: box(line.querySelector('[data-product-name]')),
         row: controls.map(box),
         heights: [line.querySelector('[data-product-name]'), ...controls].map((el) => Math.round(el.getBoundingClientRect().height)),
         pad: box(document.querySelector('${DIALOG} [data-amount-pad] button:last-child')),
         save: box(document.querySelector('[data-quick-add-submit]')),
         active: box(document.querySelector('${PRICE(1)}')),
         sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
       }`,
    )
    expect(seen.name[2] - seen.name[0]).toBe(seen.line)
    expect(seen.row.length).toBeGreaterThanOrEqual(3)
    for (const part of seen.row) expect(part[1]).toBeGreaterThanOrEqual(seen.name[3])
    for (const size of seen.heights) expect(size).toBe(40)
    expect(seen.pad[3]).toBeLessThanOrEqual(seen.save[1])
    expect(seen.save[3]).toBeLessThanOrEqual(height)
    const keypadTop = await app.page.eval<number>(
      `return document.querySelector('${DIALOG} [data-amount-pad]').getBoundingClientRect().top`,
    )
    expect(seen.active[3]).toBeLessThanOrEqual(keypadTop)
    expect(seen.sideways).toBe(false)
    await app.screenshot(`products-two-lines-${width}x${height}`)
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
    await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  }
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

const openProduct = async (app: App, name: string) => {
  const id = await app.page.eval<string>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return (await call('list_products')).find((product) => product.name === '${name}').id`,
  )
  await app.page.eval(
    `const { openEntity } = await import('/src/shared/lib/entity-link.ts'); openEntity({ kind: 'product', id: '${id}' }); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-product-card="${id}"] [data-product-history]') !== null`,
    name,
  )
  return id
}
const linesOf = (app: App, id: string) =>
  app.page.eval<number>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     return mockTransactions.flatMap((tx) => ('payment' in tx ? (tx.payment.meta.items ?? []) : [])).filter((line) => line.product_id === '${id}').length`,
  )

for (const [width, theme, name] of [
  [390, 'light', 'Рис басмати'],
  [390, 'dark', 'Масло сливочное'],
  [1280, 'light', 'Кофе в зёрнах'],
  [1280, 'dark', 'Хлеб бородинский'],
] as const) {
  test(`a product is deleted from its card, the purchases stay, «Отменить» brings it back: ${width} ${theme}`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/reports/inflation', { width, theme })
    await app.waitFor(`return document.querySelector('[data-personal-figure]') !== null`, 'the figure')
    const id = await openProduct(app, name)
    const lines = await linesOf(app, id)
    expect(lines).toBeGreaterThan(0)
    await app.click('[data-product-delete]')
    await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the question')
    await app.screenshot(`product-delete-${width}-${theme}`)
    const question = await app.page.eval<string>(
      `return document.querySelector('[data-confirm-action]').closest('[data-overlay], [role="dialog"]').textContent`,
    )
    expect(question).toContain(`Удалить «${name}»?`)
    expect(question).toMatch(/Покупки останутся/)
    await app.click('[data-confirm-action]')
    await app.waitFor(`return document.querySelector('[data-product-card]') === null`, 'the card closed')
    expect(await productNames(app)).not.toContain(name)
    expect(await linesOf(app, id)).toBe(0)
    await app.waitFor(
      `const text = document.querySelector('[data-report-inflation]').textContent; return !text.includes('${name}') && /по 4 товарам/.test(text)`,
      'the report without the product',
    )

    await app.clickText('[data-sonner-toast] button', '^Отменить$')
    await app.waitFor(
      `return document.querySelector('[data-report-inflation]').textContent.includes('${name}')`,
      'the product back in the report',
    )
    expect(await linesOf(app, id)).toBe(lines)
  })
}

test('a merge of two products is undone from the toast', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  const id = await openProduct(app, 'Рис басмати')
  const lines = await linesOf(app, id)
  await app.click('[data-product-merge]')
  await app.clickText('[data-product-merge-row]', 'Кофе в зёрнах')
  await app.waitFor(
    `return /Кофе в зёрнах/.test(document.querySelector('[data-product-card]')?.textContent ?? '')`,
    'the other product',
  )
  expect(await productNames(app)).not.toContain('Рис басмати')
  await app.clickText('[data-sonner-toast] button', '^Отменить$')
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return (await call('list_products')).some((product) => product.id === '${id}')`,
    'the product back',
  )
  expect(await linesOf(app, id)).toBe(lines)
})

test('undo of a rename brings the old name back and frees the lines the new one took', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  const id = await openProduct(app, 'Рис басмати')
  const lines = await linesOf(app, id)
  await app.click('[data-product-edit]')
  // «Сыр» is an old free title of the demo: a product that takes the name takes its lines.
  await app.type('#product-edit-name', 'Сыр')
  await app.click('button[form="product-edit"]')
  await app.waitFor(
    `return /Сыр/.test(document.querySelector('[data-product-card]')?.textContent ?? '')`,
    'the new name',
  )
  expect(await linesOf(app, id)).toBeGreaterThan(lines)
  await app.clickText('[data-sonner-toast] button', '^Отменить$')
  await app.waitFor(
    `return /Рис басмати/.test(document.querySelector('[data-product-card]')?.textContent ?? '')`,
    'the old name',
  )
  expect(await linesOf(app, id)).toBe(lines)
})

test('two quick archives are both undone, each from its own toast', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  const ids: string[] = []
  for (const name of ['Рис басмати', 'Кофе в зёрнах']) {
    ids.push(await openProduct(app, name))
    await app.click('[data-product-archive]')
    await app.waitFor(
      `return [...document.querySelectorAll('[data-sonner-toast]')].some((toast) => toast.textContent.includes('${name}'))`,
      'the toast',
    )
  }
  const archived = () =>
    app.page.eval<boolean[]>(
      `const { call } = await import('/src/shared/api/ipc.ts')
       const all = await call('list_products')
       return ${JSON.stringify(ids)}.map((id) => all.find((product) => product.id === id).archived)`,
    )
  expect(await archived()).toEqual([true, true])
  for (const name of ['Рис басмати', 'Кофе в зёрнах']) {
    await app.page.eval(
      `const toast = [...document.querySelectorAll('[data-sonner-toast]')].find((entry) => entry.textContent.includes('${name}'))
       ;[...toast.querySelectorAll('button')].find((button) => /Отменить/.test(button.textContent)).click(); return true`,
    )
  }
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return (await call('list_products')).filter((product) => ${JSON.stringify(ids)}.includes(product.id)).every((product) => !product.archived)`,
    'both back',
  )
})

for (const [width, theme] of [
  [390, 'light'],
  [390, 'dark'],
  [1280, 'light'],
  [1280, 'dark'],
] as const) {
  test(`a purchase without a quantity is marked, opens its operation, and «Назад» keeps the place: ${width} ${theme}`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width, theme })
    const id = await openProduct(app, 'Сахар')
    expect(await app.exists('[data-product-chart]')).toBe(true)
    expect(await app.text('[data-product-point]')).toMatch(/без количества/)
    expect(await app.text('[data-product-lacking]')).toMatch(/укажите, сколько купили/)
    await app.page.eval(
      `document.querySelector('[data-product-lacking]').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`product-sheet-${width}-${theme}`)

    // The long history is reachable whole; a row far down opens its own operation.
    await app.click('[data-product-more]')
    const all = await linesOf(app, id)
    await app.waitFor(`return document.querySelectorAll('[data-product-point]').length === ${all}`, 'every purchase')
    const before = await app.page.eval<number>(
      `const row = [...document.querySelectorAll('[data-product-point]')][25]
       row.scrollIntoView({ block: 'center' })
       const top = Math.round(row.getBoundingClientRect().top); row.click(); return top`,
    )
    await app.waitFor(
      `return /Сахар/.test(document.querySelector('[data-tx-card-items]')?.textContent ?? '') && document.querySelector('[data-product-card]') === null`,
      'the operation',
    )
    expect(await app.exists('[data-tx-card-edit]')).toBe(true)
    await app.page.eval(`history.back(); return true`)
    await app.waitFor(
      `const row = [...document.querySelectorAll('[data-product-point]')][25]
       return row && Math.abs(row.getBoundingClientRect().top - ${before}) <= 2`,
      'the sheet at the same row',
    )
  })
}

test('a quantity entered in the operation clears the mark, and the rest can be shown alone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'light' })
  await openProduct(app, 'Сахар')
  await app.click('[data-product-point]')
  await app.click('[data-tx-card-edit]')
  await app.waitFor(
    `return [...document.querySelectorAll('${DIALOG} [data-quick-item]')].some((line) => line.querySelector('[id^="quick-item-name"]').value === 'Сахар' && line.querySelector('[data-quick-item-quantity]'))`,
    'the quantity of the sugar',
  )
  // The product's sheet waits under the form instead of coming back on top of it.
  await app.waitFor(`return document.activeElement?.closest('${DIALOG}') !== null`, 'the focus in the form')
  expect(await app.exists('[data-product-card]')).toBe(false)
  const at = await app.page.eval<number>(
    `return [...document.querySelectorAll('${DIALOG} [data-quick-item]')].findIndex((line) => line.querySelector('[id^="quick-item-name"]').value === 'Сахар')`,
  )
  await app.page.eval(
    `document.querySelectorAll('${DIALOG} [data-quick-item]')[${at}].querySelector('[data-quick-item-quantity]').id = 'sugar-quantity'; return true`,
  )
  await app.type('#sugar-quantity', '1')
  await save(app)
  await app.waitFor(`return document.querySelector('[data-product-lacking] [role="tab"]') !== null`, 'the two lists')
  expect(await app.text('[data-product-point]')).toMatch(/1 кг/)
  await app.screenshot('product-sheet-two-lists-390-light')
  await app.page.eval(
    `const tab = [...document.querySelectorAll('[data-product-lacking] [role="tab"]')].at(-1)
     tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
  )
  await app.waitFor(
    `const rows = [...document.querySelectorAll('[data-product-point]')]
     return rows.length > 0 && rows.every((row) => row.querySelector('[data-product-point-lacking]'))`,
    'only those without a quantity',
  )
})

test('a line of the operation card links to its product, a gone one is text; nothing moves while the directory loads', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  for (const width of [1280, 390] as const) {
    await app.at('/', { width, theme: 'light' })
    await app.page.eval(
      `${URL_OF}
       const { call } = await import(urlOf('shared/api/ipc.ts'))
       const filter = (await import(urlOf('shared/lib/tx-filter.ts'))).emptyTxFilter()
       const all = await call('list_transactions', { filter })
       const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
       const { openTxDetails } = await import(urlOf('shared/lib/tx-details.ts'))
       const tx = all.find((entry) => entry.payment?.meta.items?.filter((line) => line.product_id).length > 1)
       queryClient.removeQueries({ queryKey: ['products'] })
       window.__mockLatency = 1500
       openTxDetails(tx); return true`,
    )
    const places = () =>
      app.page.eval<string>(
        `return JSON.stringify([...document.querySelectorAll('[data-tx-card-item]')].map((row) => {
           const text = document.createRange(); text.selectNodeContents(row.querySelector('dt'))
           return [row, text].map((el) => { const box = el.getBoundingClientRect(); return [box.x, box.width, box.height].map(Math.round) }) }))`,
      )
    try {
      await app.waitFor(`return document.querySelector('[data-tx-card-item]') !== null`, 'the lines')
      expect(await app.exists(CARD_PRODUCT)).toBe(false)
      const before = await places()
      await app.waitFor(`return document.querySelector('${CARD_PRODUCT}') !== null`, 'the links')
      expect(await places()).toBe(before)
    } finally {
      await app.page.eval(`window.__mockLatency = undefined; return true`)
    }
    // The first product leaves the directory while the card still has its id: the same text in the same place, no link.
    const linked = await places()
    const gone = await app.page.eval<{ id: string; name: string }>(
      `${URL_OF}
       const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
       const id = document.querySelector('${CARD_PRODUCT}').dataset.entity.split(':')[1]
       const name = document.querySelector('${CARD_PRODUCT}').textContent.trim()
       queryClient.setQueryData(['products', 'list'], (list) => list.filter((product) => product.id !== id))
       return { id, name }`,
    )
    await app.waitFor(`return document.querySelector('[data-tx-card-item-plain]') !== null`, 'the plain line')
    expect((await app.text('[data-tx-card-item-plain]')).trim()).toBe(gone.name)
    expect(await app.exists(`[data-entity="product:${gone.id}"]`)).toBe(false)
    expect(await places()).toBe(linked)
    await app.click(CARD_PRODUCT)
    await app.waitFor(
      `return document.querySelector('[data-product-card] [data-product-history]') !== null`,
      'the product',
    )
  }
})

test('a price per gram far below a kopek is shown with its digits, not as 0,00', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'light' })
  const id = await openProduct(app, 'Рис басмати')
  await app.page.eval(
    `${URL_OF}
     const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
     queryClient.setQueryData(['products', 'detail', '${id}'], (detail) => ({
       ...detail,
       product: { ...detail.product, unit: 'г' },
       history: detail.history.map((entry) => ({
         ...entry,
         points: entry.points.map((point) => ({ ...point, price: '0.04', quantity: '1000', unit_price: '0.00004' })),
       })),
     }))
     return true`,
  )
  await app.waitFor(
    `return /0,00004/.test(document.querySelector('[data-product-point]')?.textContent ?? '')`,
    'the price per gram',
  )
  expect(await app.text('[data-product-chart]')).toMatch(/0,00004 RUB/)
  expect(await app.text('[data-product-chart] svg')).toMatch(/0,00002/)
  await app.page.eval(`document.querySelector('[data-product-chart]').scrollIntoView({ block: 'start' }); return true`)
  await app.screenshot('product-sheet-per-gram-390-light')
})
