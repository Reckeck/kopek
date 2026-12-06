import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

// receipt-tax-cashback M1: «По чеку» under «Ещё» of an expense, the rate line, and the operation card.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'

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

async function pickFirstCategory(app: App) {
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
}

async function pickCurrency(app: App, code: string) {
  await app.click('#quick-receipt-currency')
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]').querySelector('input').id = 'receipt-search'; return true`,
  )
  await app.type('#receipt-search', code)
  await app.clickText('[role="option"]', code)
}

async function fillReceipt(app: App) {
  await app.type(AMOUNT, '36')
  await pickFirstCategory(app)
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('#quick-receipt') !== null`, 'the receipt field')
  await app.type('#quick-receipt', '1200')
  await pickCurrency(app, 'thb')
  await app.waitFor(
    `return /THB/.test(document.querySelector('[data-receipt-rate]')?.textContent ?? '')`,
    'the effective rate line',
  )
}

test('desktop: «По чеку» in «Ещё» shows the rate line, saves, and the card shows it', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openQuickAdd(app)
  await fillReceipt(app)
  await app.screenshot('receipt-quick-add-1280')
  expect(await app.text('[data-receipt-rate]')).toContain('= 33,33')
  await app.press('Escape')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')

  await app.at('/money/operations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const rows = [...document.querySelectorAll('[data-tx-open]')]
     const row = rows.find((el) => /(^|\\D)36(\\D|$)/.test(el.closest('[data-tx-row], [data-tx-compact]')?.textContent ?? '') )
     if (!row) throw new Error('no row: ' + rows.slice(0, 4).map((el) => el.closest('[data-tx-row], [data-tx-compact]')?.textContent).join(' / '))
     row.click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-receipt]') !== null`, 'the receipt in the card')
  await app.screenshot('receipt-card-1280')
  expect(await app.text('[data-tx-card-receipt]')).toContain('По чеку')
})

test('phone: the receipt field and the card fit 390 px', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await openQuickAdd(app)
  await fillReceipt(app)
  await app.screenshot('receipt-quick-add-390')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
  await app.press('Escape')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  await app.at('/money/operations', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const rows = [...document.querySelectorAll('[data-tx-open]')]
     const row = rows.find((el) => /(^|\\D)36(\\D|$)/.test(el.closest('[data-tx-row], [data-tx-compact]')?.textContent ?? '') )
     if (!row) throw new Error('no row: ' + rows.slice(0, 4).map((el) => el.closest('[data-tx-row], [data-tx-compact]')?.textContent).join(' / '))
     row.click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-receipt]') !== null`, 'the receipt in the card')
  await app.screenshot('receipt-card-390')
})
