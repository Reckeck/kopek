import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'

// purchase-items W1: price tags in Quick add — the owner's example from the amount paid to the card, tags only, a sum
// above the price, editing, cash.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
/** The window of «Что купили» (W4) over the form, and the price of the line open in it. */
const WINDOW = '[data-overlay="quick-items"]'
const PRICE = '#quick-item-price'
type Theme = 'light' | 'dark'

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false
       const { txDetailsTx } = await import('/src/shared/lib/tx-details.ts'); txDetailsTx.value = null; return true`,
    )
  } finally {
    await app.close()
  }
})

async function openQuickAdd(app: App, store: string) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('${store}')`, store)
}

async function pickFirstCategory(app: App) {
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
}

/** The currency segment of `scope` (the first tag or the amount): picks `code` in the shared picker. */
async function pickCurrency(app: App, scope: string, code: string) {
  await app.click(`${scope} [data-money-currency]`)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]').querySelector('input').id = 'items-search'; return true`,
  )
  await app.type('#items-search', code)
  await app.clickText('[role="option"]', code)
}

/** «Что купили» → «Только цена, без названия»: the first bare price. */
async function openTags(app: App) {
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-product-choice]') !== null`, 'the select')
  await barePrice(app)
}
async function barePrice(app: App) {
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await app.waitFor(`return document.activeElement?.id === 'quick-item-price'`, 'the price focused')
}
/** «Готово» of the line: back to the list of the lines. */
async function toLines(app: App) {
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-quick-items]') !== null`, 'the lines')
}
async function closeTags(app: App) {
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
}

async function save(app: App) {
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
}

const last = (app: App) =>
  app.page.eval<Transaction>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     return mockTransactions.filter((tx) => 'payment' in tx && tx.payment.meta.items?.length).at(-1)`,
  )

async function ownersExample(app: App, width: Width, theme: Theme) {
  const shot = (name: string) => app.screenshot(`items-${name}-${width}-${theme}`)
  await makeCard(app, { feePercent: '2.1' })
  await app.at('/', { width, theme })
  await openQuickAdd(app, 'Bybit Card')
  await shot('closed')

  // 36,80 USDT left the account; the tags are 800 and 400 baht.
  await app.type(AMOUNT, '36,80')
  await openTags(app)
  await pickCurrency(app, WINDOW, 'thb')
  await app.type(PRICE, '800')
  await shot('one-tag')
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await barePrice(app)
  await app.type(PRICE, '400')
  await app.press('Enter')
  await app.waitFor(
    `return /Потеря на конвертации|Выгода на конвертации|Нет курса/.test(document.querySelector('${WINDOW} [data-quick-items-note]')?.textContent ?? '')`,
    'the loss line',
  )
  expect(await app.text(`${WINDOW} [data-quick-items-total]`)).toMatch(/1\s?200/)
  await shot('two-tags')
  await closeTags(app)
  expect(await app.value(AMOUNT)).toMatch(/36[,.]8/)
  expect(await app.text(`${DIALOG} [data-quick-items-row]`)).toMatch(/2 товара.*1\s?200/s)
  expect(await app.exists('[data-foreign-charge]')).toBe(false)
  await shot('row')
  if (width === 390) {
    const cut = await app.page.eval<number>(
      `const pad = document.querySelector('${DIALOG} [data-amount-pad]').getBoundingClientRect()
       const save = document.querySelector('[data-quick-add-submit]').getBoundingClientRect()
       return Math.round(pad.bottom - save.top)`,
    )
    expect(cut).toBeLessThanOrEqual(0)
  }
  await pickFirstCategory(app)
  await save(app)
  const tx = await last(app)
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(Number(tx.payment.amount)).toBe(36.8)
  expect(tx.payment.asset.symbol).toBe('USDT')
  expect(tx.payment.meta.receipt).toEqual({ amount: '1200', currency: 'thb' })
  expect(tx.payment.meta.items).toEqual([
    { title: '', price: '800' },
    { title: '', price: '400' },
  ])

  // The card lists them above «Во сколько обошлось».
  await app.page.eval(
    `const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
     const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     openTxDetails(mockTransactions.find((entry) => entry.payment?.meta.id === '${tx.payment.meta.id}')); return true`,
  )
  await app.waitFor(`return document.querySelectorAll('[data-tx-card-item]').length === 2`, 'the card lines')
  expect(await app.exists('[data-tx-card-items-rest]')).toBe(false)
  await app.waitFor(`return document.querySelector('[data-tx-card-cost]') !== null`, 'the cost block')
  await shot('card')

  // Editing from the card: the charge on top, the tags below; a cheaper tag lowers the price.
  await app.click('[data-tx-card-edit]')
  await app.waitFor(
    `return document.querySelector('[data-quick-edit] [data-quick-items-row]') !== null`,
    'the edit form with the row',
  )
  expect(await app.value(AMOUNT)).toMatch(/36[,.]8/)
  await shot('edit')
  await app.click('[data-quick-edit] [data-quick-items-row]')
  await app.click(`${WINDOW} [data-quick-item]:nth-child(2) [data-quick-item-edit]`)
  await app.type(PRICE, '300')
  await toLines(app)
  await closeTags(app)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the edit to close')
  const edited = await last(app)
  if (!('payment' in edited)) throw new Error('not a payment')
  expect(edited.payment.meta.receipt).toEqual({ amount: '1100', currency: 'thb' })
  expect(Number(edited.payment.amount)).toBe(36.8)
}

async function tagsOnly(app: App, width: Width, theme: Theme) {
  await openQuickAdd(app, 'Bybit Card')
  await openTags(app)
  await pickCurrency(app, WINDOW, 'thb')
  await app.type(PRICE, '1200')
  await toLines(app)
  await app.waitFor(
    `return /Спишется ≈/.test(document.querySelector('${WINDOW} [data-quick-items-note]')?.textContent ?? '')`,
    'the estimate',
  )
  await app.screenshot(`items-tags-only-${width}-${theme}`)
  await closeTags(app)
  await pickFirstCategory(app)
  await save(app)
  const tx = await last(app)
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(tx.payment.meta.receipt).toMatchObject({ amount: '1200', currency: 'thb', estimated: true })
  expect(Number(tx.payment.amount)).toBeGreaterThan(0)
}

async function aboveThePrice(app: App, width: Width, theme: Theme) {
  await openQuickAdd(app, 'Bybit Card')
  // A phone with «Списано» open has no room for the chip: there the tags are in the paid currency.
  if (width === 1280) await pickCurrency(app, DIALOG, 'thb')
  await app.type(AMOUNT, width === 1280 ? '1200' : '36,80')
  await openTags(app)
  await app.type(PRICE, width === 1280 ? '1300' : '40')
  await toLines(app)
  await closeTags(app)
  await pickFirstCategory(app)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return /дороже покупки/.test(document.querySelector('${DIALOG}')?.textContent ?? '')`, 'the error')
  await app.waitFor(`return document.activeElement?.hasAttribute('data-quick-items-row')`, 'the row focused')
  expect(await app.exists(DIALOG)).toBe(true)
  await app.screenshot(`items-error-${width}-${theme}`)
  // The window says it too, beside the total.
  await app.click(`${DIALOG} [data-quick-items-row]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-quick-items-error]') !== null`, 'the error inside')
}

async function cash(app: App, width: Width) {
  const cashId = await app.page.eval<string>(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const cash = mockStores.find((store) => store.kind === 'cash' && !store.parent_id && !store.archived)
     localStorage.setItem('quick-add.store', cash.id); return cash.id`,
  )
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
  await app.type(AMOUNT, '500')
  await openTags(app)
  expect(await app.exists(`${WINDOW} button[data-money-currency]:not([disabled])`)).toBe(false)
  await app.type(PRICE, '300')
  // A name given later keeps the price that was typed.
  await app.click('[data-quick-item-name]')
  await app.type(`${WINDOW} [data-picker-search] input`, `Рис ${width}`)
  await app.waitFor(`return document.querySelector('[data-product-create]') !== null`, '«Создать»')
  await app.click('[data-product-create]')
  await app.waitFor(`return document.querySelector('${PRICE}') !== null`, 'the line again')
  expect(await app.value(PRICE)).toBe('300')
  await toLines(app)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-quick-items-rest]') !== null`, 'the rest')
  expect(await app.text(`${WINDOW} [data-quick-items-rest]`)).toMatch(/200/)
  await closeTags(app)
  await pickFirstCategory(app)
  await save(app)
  const tx = await last(app)
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(tx.payment.store_id).toBe(cashId)
  expect(tx.payment.meta.receipt).toBeUndefined()
  expect(tx.payment.meta.items).toMatchObject([{ title: `Рис ${width}`, price: '300' }])
}

/** The amount left empty is the sum of the tags: shown in the field, replaced by the first digit, back when emptied. */
async function sumOfTheTags(app: App, width: Width, theme: Theme) {
  const shown = () =>
    app.page.eval<string>(`return document.querySelector('${DIALOG} ${AMOUNT}').getAttribute('placeholder')`)
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
  await openTags(app)
  await app.type(PRICE, '300')
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await barePrice(app)
  await app.type(PRICE, '45,5')
  await toLines(app)
  await closeTags(app)
  expect(await app.value(AMOUNT)).toBe('')
  expect(await shown()).toMatch(/^345[,.]5$/)
  await app.screenshot(`items-sum-${width}-${theme}`)
  await app.type(AMOUNT, '500')
  expect(await app.value(AMOUNT)).toBe('500')
  await app.type(AMOUNT, '')
  await app.waitFor(
    `return /^345[,.]5$/.test(document.querySelector('${DIALOG} ${AMOUNT}').getAttribute('placeholder'))`,
    'the sum again',
  )
  await pickFirstCategory(app)
  await save(app)
  const tx = await last(app)
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(Number(tx.payment.amount)).toBe(345.5)
}

for (const width of [1280, 390] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${width} ${theme}: the owner's example, tags only, a sum above the price, editing`, async ({ app }) => {
      await app.unlock({ locale: 'ru' })
      await ownersExample(app, width, theme)
      await tagsOnly(app, width, theme)
      await aboveThePrice(app, width, theme)
      if (width === 390)
        expect(
          await app.page.eval<boolean>(
            `return document.documentElement.scrollWidth <= document.documentElement.clientWidth`,
          ),
        ).toBe(true)
    })
  }
  test(`${width}: an amount left empty is the sum of the tags`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width, theme: width === 390 ? 'dark' : 'light' })
    await sumOfTheTags(app, width, width === 390 ? 'dark' : 'light')
  })
  test(`${width}: cash pays from a pocket, the tags are only a list`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    await cash(app, width)
  })
}
