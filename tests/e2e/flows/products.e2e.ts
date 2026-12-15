import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { URL_OF } from '../harness/in-page'

// purchase-items W2: the product directory — the product select of «Что купили» (W4: in its own window), «Как в прошлый раз» and the one-tap
// chips, «Товары» of a budget category and the product's card from the search. The mock seeds Молоко 3,2%, Хлеб
// бородинский, Рис басмати, Кофе в зёрнах on the demo's grocery payments (in roubles) and «Сыр» as an old free title.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
/** A line of the operation card that links to its product. */
const CARD_PRODUCT = '[data-tx-card-item] a[data-entity^="product:"]'
/** The window of «Что купили» over the form. */
const WINDOW = '[data-overlay="quick-items"]'
const SEARCH = `${WINDOW} [data-picker-search] input`
const QUANTITY = '#quick-item-quantity'
const PRICE = '#quick-item-price'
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

/** Quick add on a rouble account with «Продукты» chosen, the window at the choice: prices in roubles, a history. */
async function openGroceries(app: App) {
  await openForm(app, 'groceries')
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.querySelector('[data-product-suggestion]') !== null`, 'the list before typing')
}

const atStep = (app: App, name: 'list' | 'choose' | 'line') =>
  app.waitFor(`return document.querySelector('${WINDOW} [data-quick-items-step="${name}"]') !== null`, `step ${name}`)
const lineNames = (app: App) =>
  app.page.eval<string[]>(
    `return [...document.querySelectorAll('${WINDOW} [data-quick-item-title]')].map((el) => el.textContent.trim())`,
  )
const closeForm = async (app: App) => {
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
}
const priceNumber = async (app: App) => Number((await app.value(PRICE)).replace(/\s/g, '').replace(',', '.'))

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

async function search(app: App, text: string) {
  await app.type(SEARCH, text)
  await app.waitFor(
    `return document.querySelector('[data-product-create], [data-product-suggestion]') !== null && document.querySelector('[data-product-searching]') === null`,
    'the answer',
  )
}

async function pickMilk(app: App, width: Width, theme: Theme) {
  await app.at('/', { width, theme })
  await openGroceries(app)
  await app.screenshot(`products-select-${width}-${theme}`)
  await search(app, 'мол')
  await app.waitFor(
    `const rows = document.querySelectorAll('[data-product-suggestion]')
     return rows.length === 1 && /Молоко 3,2%/.test(rows[0].textContent)`,
    'Молоко alone',
  )
  expect(await app.text('[data-product-suggestion]')).toMatch(/Куплен \d+ раз/)
  await app.screenshot(`products-typing-${width}-${theme}`)
  await app.press('Enter')
  await atStep(app, 'line')
  expect(await app.text('[data-quick-item-name]')).toMatch(/Молоко 3,2%/)
  expect(await priceNumber(app)).toBeGreaterThan(0)
  await app.waitFor(`return document.activeElement?.id === 'quick-item-price'`, 'the price focused')
  await app.press('Enter')
  await atStep(app, 'list')
  expect(await lineNames(app)).toEqual(['Молоко 3,2%'])
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
  expect(await app.text(`${DIALOG} [data-quick-items-row]`)).toMatch(/Молоко 3,2%/)
  await app.type(AMOUNT, '500')
  await save(app)
  const items = await lastItems(app)
  expect(items[0]?.title).toBe('Молоко 3,2%')
  expect(items[0]?.product_id).toBeTruthy()
}

const lastList = (app: App) =>
  app.page.eval<LastPurchaseList>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     return call('get_last_purchase_list', { input: { category_id: 'groceries' } })`,
  )

test('the select is full before typing: the last price and how often, most bought in the category first', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  for (const width of [1280, 390] as const) {
    await app.at('/', { width, theme: 'light' })
    await openGroceries(app)
    const seen = await app.page.eval<{ counts: number[]; priced: boolean; below: boolean; keyboard: boolean }>(
      `const rows = [...document.querySelectorAll('[data-product-suggestion]')]
       const search = document.querySelector('${SEARCH}')
       return {
         counts: rows.map((row) => Number(/(\\d+) раз/.exec(row.textContent)?.[1] ?? 0)),
         priced: /\\d.*₽/.test(rows[0].textContent),
         below: rows[0].getBoundingClientRect().top >= search.getBoundingClientRect().bottom,
         keyboard: document.activeElement === search,
       }`,
    )
    expect(seen.counts.length).toBeGreaterThan(3)
    expect(seen.counts[0]).toBeGreaterThan(0)
    expect(seen.priced).toBe(true)
    expect(seen.below).toBe(true)
    // A phone shows the whole list, its keyboard waits for a tap on the search.
    if (width === 390) expect(seen.keyboard).toBe(false)
    await closeForm(app)
  }
})

test('«Как в прошлый раз» fills the lines of the last list, a chip adds a product', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'dark' })
  await openForm(app, 'groceries')
  const list = await lastList(app)
  await app.click(`${DIALOG} [data-quick-items-chip-last]`)
  await atStep(app, 'list')
  expect(await lineNames(app)).toEqual(list.items.map((item) => item.title))
  await app.screenshot('products-last-list-390-dark')
  // Without the last list the same button inside the window fills it.
  for (let left = list.items.length; left > 0; left -= 1) await app.click(`${WINDOW} [data-quick-item-remove]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-quick-item]') === null`, 'every line removed')
  await app.click(`${WINDOW} [data-quick-items-last]`)
  await app.waitFor(
    `return document.querySelectorAll('${WINDOW} [data-quick-item]').length === ${list.items.length}`,
    'the last list again',
  )
  await app.click(`${WINDOW} [data-quick-items-top]`)
  await app.waitFor(
    `return document.querySelectorAll('${WINDOW} [data-quick-item]').length === ${list.items.length + 1}`,
    'a line from the chip',
  )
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
    const heights = await app.page.eval<number[]>(
      `return [...document.querySelectorAll('${DIALOG} [data-quick-chips] button')].map((el) => Math.round(el.getBoundingClientRect().height))`,
    )
    expect(new Set(heights)).toEqual(new Set([40]))
    await app.click(`${DIALOG} [data-quick-items-chip-last]`)
    const list = await lastList(app)
    await atStep(app, 'list')
    expect(await lineNames(app)).toEqual(list.items.map((item) => item.title))
    expect(await app.exists(`${WINDOW} [data-quick-items-last][disabled]`)).toBe(true)
    await app.screenshot(`products-filled-${width}-light`)
    await app.click(`${WINDOW} [data-quick-item-edit]`)
    await atStep(app, 'line')
    expect(await app.text('[data-quick-item-name]')).toContain(list.items[0]?.title)
    expect(await priceNumber(app)).toBe(Number(list.items[0]?.price))
    await closeForm(app)
  }
})

test('1280 dark: «мол» picks Молоко, its last price fills the line, the line is saved with the product', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await pickMilk(app, 1280, 'dark')
})

test('390 dark: the same by touch', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await pickMilk(app, 390, 'dark')
})

test('«Назад» and Esc close only the top layer and keep what was typed', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openGroceries(app)
  await app.clickText('[data-product-suggestion]', 'Молоко')
  await atStep(app, 'line')
  await app.type(QUANTITY, '3')
  await app.type(PRICE, '321')
  await app.press('Escape')
  await atStep(app, 'list')
  expect(await app.text(`${WINDOW} [data-quick-item]`)).toMatch(/3.*107.*321/s)
  // A search left half-way is still there; the currency picker over a line closes before the line.
  await app.click(`${WINDOW} [data-quick-item-add]`)
  await app.type(SEARCH, 'рис')
  await app.click(`${WINDOW} [data-quick-items-back]`)
  await atStep(app, 'list')
  await app.click(`${WINDOW} [data-quick-item-add]`)
  expect(await app.value(SEARCH)).toBe('рис')
  await app.press('Escape')
  await atStep(app, 'list')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
  expect(await app.text(`${DIALOG} [data-quick-items-row]`)).toMatch(/Молоко 3,2%.*321/s)
  // Nothing chosen: the way back leaves no empty line.
  await app.click(`${DIALOG} [data-quick-items-row]`)
  await app.click(`${WINDOW} [data-quick-item-remove]`)
  await app.click(`${WINDOW} [data-quick-item-add]`)
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await atStep(app, 'line')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'nothing to list')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-items-chip]') !== null`, 'the chip again')
})

test('«Создать» makes a new product and links the line', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openGroceries(app)
  await search(app, 'Сметана 20%')
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, '«Создать»')
  await app.screenshot('products-create-1280-light')
  await app.click('[data-product-create]')
  await atStep(app, 'line')
  expect(await productNames(app)).toContain('Сметана 20%')
  await app.type(PRICE, '120')
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await atStep(app, 'list')
  await app.click(`${WINDOW} [data-quick-items-done]`)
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
const windowHeight = (app: App) =>
  app.page.eval<number>(`return Math.round(document.querySelector('${WINDOW}').getBoundingClientRect().height)`)

test('a slow answer: only matching rows stay, no «Создать», the window keeps its height, Enter makes no product', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openGroceries(app)
  const height = await windowHeight(app)
  await search(app, 'о')
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, 'the answer to «о»')
  expect(await rowNames(app)).toContain('Хлеб бородинский')
  const products = await productNames(app)
  await slowAnswers(app, 4000)
  try {
    await app.type(SEARCH, 'моло')
    await app.waitFor(`return document.querySelector('[data-product-searching]') !== null`, 'the answer on its way')
    expect(await rowNames(app)).toEqual(['Молоко 3,2%'])
    expect(await app.exists('[data-product-create]')).toBe(false)
    expect(await windowHeight(app)).toBe(height)

    // Nothing of the old rows matches: Enter neither picks an old row nor creates.
    await app.type(SEARCH, 'Сметана 15%')
    await app.waitFor(`return document.querySelector('[data-product-suggestion]') === null`, 'the old rows gone')
    expect(await app.exists('[data-product-create]')).toBe(false)
    await app.press('Enter')
    expect(await app.exists(`${WINDOW} [data-quick-items-step="choose"]`)).toBe(true)
    expect(await app.value(SEARCH)).toBe('Сметана 15%')
    expect(await productNames(app)).toEqual(products)
  } finally {
    await slowAnswers(app, null)
  }
  await app.type(SEARCH, 'моло')
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, '«Создать» with the answer')
  expect(await app.exists('[data-product-searching]')).toBe(false)
  expect(await rowNames(app)).toEqual(['Молоко 3,2%'])
  expect(await windowHeight(app)).toBe(height)
})

test('every step fits the screen, targets are 40 px, a phone types with the keypad, the form has no line fields', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  for (const [width, height, theme] of [
    [390, 844, 'light'],
    [360, 740, 'light'],
    [390, 844, 'dark'],
    [1280, 800, 'light'],
  ] as const) {
    const size = `${width}x${height}-${theme}`
    const phone = width !== 1280
    await app.at('/', { width: phone ? 390 : 1280, theme })
    if (phone) await app.page.viewport(width, height, true)
    await openGroceries(app)
    const fits = async () => {
      const bad = await app.page.eval<string[]>(
        `const panel = document.querySelector('${WINDOW}')
         const out = [...panel.querySelectorAll('button, input')].filter((el) => el.offsetParent && !el.closest('[data-product-list], [data-quick-items-typical]'))
           .map((el) => [el.outerHTML.slice(0, 90), el.getBoundingClientRect()])
           .filter(([, box]) => box.bottom > ${height} || box.left < 0 || box.right > ${width})
           .map(([html]) => html)
         if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('sideways')
         return out`,
      )
      expect(bad).toEqual([])
    }
    await fits()
    await app.screenshot(`products-select-${size}`)
    if (phone) {
      // The system keyboard takes some 300 px of the page: the search and the first rows stay above it.
      await app.page.viewport(width, height - 300, true)
      const visible = () =>
        app.page.eval<number>(
          `const list = document.querySelector('[data-product-list]').getBoundingClientRect()
           const search = document.querySelector('${SEARCH}').getBoundingClientRect()
           if (search.top < 0 || list.bottom > innerHeight) return 0
           return [...document.querySelectorAll('[data-product-suggestion]')].filter((row) => row.getBoundingClientRect().bottom <= list.bottom).length`,
        )
      await expect.poll(visible).toBeGreaterThanOrEqual(3)
      await app.screenshot(`products-select-keyboard-${size}`)
      await app.page.viewport(width, height, true)
    }
    // Bought before: the row and «Ещё товар».
    for (const name of ['Рис басмати', 'Молоко']) {
      await app.clickText('[data-product-suggestion]', name)
      await atStep(app, 'line')
      await fits()
      if (name === 'Рис басмати') await app.screenshot(`products-line-${size}`)
      await app.click(`${WINDOW} [data-quick-items-aside]`)
      await atStep(app, 'choose')
    }
    await search(app, 'мо')
    await app.screenshot(`products-typing-${size}`)
    const fresh = `Сметана ${width} ${theme}`
    await search(app, fresh)
    await app.screenshot(`products-create-${size}`)
    await app.click('[data-product-create]')
    await atStep(app, 'line')
    await app.screenshot(`products-new-line-${size}`)
    if (phone) for (const key of ['1', '2', '0']) await app.clickText(`${WINDOW} [data-amount-pad] button`, key)
    else await app.type(PRICE, '120')
    expect(await app.value(PRICE)).toBe('120')
    await app.click(`${WINDOW} [data-quick-items-done]`)
    await atStep(app, 'list')
    expect(await lineNames(app)).toEqual(['Рис басмати', 'Молоко 3,2%', fresh])
    await fits()
    const targets = await app.page.eval<number[]>(
      `return [...document.querySelectorAll('${WINDOW} [data-quick-item] button')].flatMap((el) => {
         const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)] })`,
    )
    for (const side of targets) expect(side).toBeGreaterThanOrEqual(40)
    await app.screenshot(`products-lines-${size}`)
    await app.click(`${WINDOW} [data-quick-items-done]`)
    await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
    expect(await app.exists(`${DIALOG} [id^="quick-item"]`)).toBe(false)
    await app.type(AMOUNT, '500')
    await app.screenshot(`products-form-${size}`)
    if (!phone) {
      await closeForm(app)
      continue
    }
    const form = await app.page.eval<{ pad: number; save: number; bottom: number }>(
      `const box = (selector) => document.querySelector(selector).getBoundingClientRect()
       return { pad: box('${DIALOG} [data-amount-pad]').bottom, save: box('[data-quick-add-submit]').top, bottom: box('[data-quick-add-submit]').bottom }`,
    )
    expect(form.pad).toBeLessThanOrEqual(form.save)
    expect(form.bottom).toBeLessThanOrEqual(height)
    await closeForm(app)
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
    `return document.querySelector('${DIALOG} [data-quick-items-row]') !== null`,
    'the row of the lines',
  )
  // The product's sheet waits under the form instead of coming back on top of it.
  await app.waitFor(`return document.activeElement?.closest('${DIALOG}') !== null`, 'the focus in the form')
  expect(await app.exists('[data-product-card]')).toBe(false)
  await app.click(`${DIALOG} [data-quick-items-row]`)
  await atStep(app, 'list')
  await app.waitFor(
    `return [...document.querySelectorAll('${WINDOW} [data-quick-item]')].some((line) => /Сахар.*без количества/s.test(line.textContent))`,
    '«без количества» on the sugar',
  )
  await app.screenshot('products-edit-lines-390-light')
  await app.clickText(`${WINDOW} [data-quick-item-edit]`, 'Сахар')
  await app.waitFor(`return document.activeElement?.id === 'quick-item-quantity'`, 'the quantity asked first')
  await app.type(QUANTITY, '1')
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await atStep(app, 'list')
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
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
