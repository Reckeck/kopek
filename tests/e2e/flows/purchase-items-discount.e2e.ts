import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'

// item-discount: a line's «Скидка» and «Скидка на чек» in «Что купили» — the total and the empty amount after them,
// «Сэкономлено», what is stored, and the card.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const WINDOW = '[data-overlay="quick-items"]'
const PRICE = '#quick-item-price'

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

async function barePrice(app: App) {
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await app.waitFor(`return document.activeElement?.id === 'quick-item-price'`, 'the price focused')
}

const noSideScroll = (app: App, scope: string) =>
  app.page.eval<boolean>(
    `const box = document.querySelector('${scope}') ?? document.documentElement
     return box.scrollWidth <= box.clientWidth && document.documentElement.scrollWidth <= document.documentElement.clientWidth`,
  )

async function discounts(app: App, width: Width) {
  await app.at('/', { width, theme: 'light' })
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-product-choice]') !== null`, 'the select')
  await barePrice(app)

  // 800 with 100 off the line, then 400.
  await app.type(PRICE, '800')
  await app.click(`${WINDOW} [data-quick-item-discount-open]`)
  await app.waitFor(`return document.activeElement?.id === 'quick-item-discount'`, 'the discount focused')
  await app.type('#quick-item-discount', '100')
  await app.screenshot(`items-discount-line-${width}-light`)
  expect(await noSideScroll(app, WINDOW)).toBe(true)
  await app.click(`${WINDOW} [data-quick-items-aside]`)
  await barePrice(app)
  await app.type(PRICE, '400')
  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW} [data-quick-items]') !== null`, 'the lines')
  expect(await app.exists(`${WINDOW} [data-quick-item-full-price]`)).toBe(true)

  // 10 % off the receipt: (700 + 400) × 10 % = 110, the total 990, 210 saved.
  await app.click(`${WINDOW} [data-quick-items-discount-open]`)
  await app.waitFor(`return document.activeElement?.id === 'quick-items-discount'`, 'the receipt discount focused')
  await app.type('#quick-items-discount', '10')
  await app.click(`${WINDOW} [data-quick-items-discount] [data-quick-discount-unit]`)
  await app.waitFor(
    `return /990/.test(document.querySelector('${WINDOW} [data-quick-items-total]')?.textContent ?? '')`,
    'the total after the discounts',
  )
  expect(await app.text(`${WINDOW} [data-quick-items-saved]`)).toMatch(/210/)
  expect(await noSideScroll(app, WINDOW)).toBe(true)
  await app.screenshot(`items-discount-${width}-light`)

  await app.click(`${WINDOW} [data-quick-items-done]`)
  await app.waitFor(`return document.querySelector('${WINDOW}') === null`, 'the window to close')
  expect(await app.value(AMOUNT)).toBe('')
  expect(
    await app.page.eval<string>(`return document.querySelector('${DIALOG} ${AMOUNT}').getAttribute('placeholder')`),
  ).toMatch(/^990$/)
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')

  const tx = await app.page.eval<Transaction>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     return mockTransactions.filter((tx) => 'payment' in tx && tx.payment.meta.items_discount).at(-1)`,
  )
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(Number(tx.payment.amount)).toBe(990)
  expect(tx.payment.meta.items).toEqual([
    { title: '', price: '800', discount: '100' },
    { title: '', price: '400' },
  ])
  expect(Number(tx.payment.meta.items_discount)).toBe(110)

  await app.page.eval(
    `const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
     const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     openTxDetails(mockTransactions.find((entry) => entry.payment?.meta.id === '${tx.payment.meta.id}')); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-items-saved]') !== null`, 'the card saving')
  expect(await app.text('[data-tx-card-items-discount]')).toMatch(/110/)
  expect(await app.text('[data-tx-card-items-saved]')).toMatch(/210/)
  expect(await noSideScroll(app, 'body')).toBe(true)
  await app.screenshot(`items-discount-card-${width}-light`)
}

for (const width of [1280, 390, 360] as const) {
  test(`${width}: a line's and the receipt's discount make the total, the saving and the card`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await discounts(app, width)
  })
}
