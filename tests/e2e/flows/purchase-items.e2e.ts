import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'

// purchase-items W1: price tags in Quick add — the owner's example from the amount paid to the card, tags only, a sum
// above the price, editing, cash.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const TAG = (index: number) => `#quick-item-${index}`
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

async function openTags(app: App) {
  await app.click(`${DIALOG} [data-quick-items-chip]`)
  await app.waitFor(`return document.activeElement?.id === 'quick-item-0'`, 'the first price focused')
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
  await pickCurrency(app, `${DIALOG} [data-quick-item]`, 'thb')
  await app.type(TAG(0), '800')
  await shot('one-tag')
  await app.press('Enter')
  await app.waitFor(`return document.activeElement?.id === 'quick-item-1'`, 'Enter adds a line')
  await app.type(TAG(1), '400')
  await app.waitFor(
    `return /Потеря на конвертации|Выгода на конвертации|Нет курса/.test(document.querySelector('${DIALOG} [data-quick-items-note]')?.textContent ?? '')`,
    'the loss line',
  )
  expect(await app.value(AMOUNT)).toMatch(/36[,.]8/)
  expect(await app.text(`${DIALOG} [data-quick-items-total]`)).toMatch(/1\s?200/)
  expect(await app.exists('[data-foreign-charge]')).toBe(false)
  await shot('two-tags')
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
  await app.waitFor(`return document.querySelector('[data-quick-edit] ${TAG(1)}') !== null`, 'the edit form with tags')
  expect(await app.value(AMOUNT)).toMatch(/36[,.]8/)
  await shot('edit')
  await app.type(TAG(1), '300')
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
  await pickCurrency(app, `${DIALOG} [data-quick-item]`, 'thb')
  await app.type(TAG(0), '1200')
  await app.waitFor(
    `return /Спишется ≈/.test(document.querySelector('${DIALOG} [data-quick-items-note]')?.textContent ?? '')`,
    'the estimate',
  )
  await app.screenshot(`items-tags-only-${width}-${theme}`)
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
  await app.type(TAG(0), width === 1280 ? '1300' : '40')
  await pickFirstCategory(app)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(
    `return /дороже покупки/.test(document.querySelector('${DIALOG} [data-quick-items-note]')?.textContent ?? '')`,
    'the error',
  )
  expect(await app.exists(DIALOG)).toBe(true)
  await app.screenshot(`items-error-${width}-${theme}`)
}

async function cash(app: App) {
  const cashId = await app.page.eval<string>(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const cash = mockStores.find((store) => store.kind === 'cash' && !store.parent_id && !store.archived)
     localStorage.setItem('quick-add.store', cash.id); return cash.id`,
  )
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the form')
  await app.type(AMOUNT, '500')
  await openTags(app)
  expect(await app.exists(`${DIALOG} [data-quick-item] button[data-money-currency]:not([disabled])`)).toBe(false)
  await app.type(TAG(0), '300')
  await app.type(`${DIALOG} [data-quick-item-title]`, 'Рис')
  await app.waitFor(
    `return /остальное/.test(document.querySelector('${DIALOG} [data-quick-items-total]')?.textContent ?? '')`,
    'the rest',
  )
  await pickFirstCategory(app)
  await save(app)
  const tx = await last(app)
  if (!('payment' in tx)) throw new Error('not a payment')
  expect(tx.payment.store_id).toBe(cashId)
  expect(tx.payment.meta.receipt).toBeUndefined()
  expect(tx.payment.meta.items).toEqual([{ title: 'Рис', price: '300' }])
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
  test(`${width}: cash pays from a pocket, the tags are only a list`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    await cash(app)
  })
}
