import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

// receipt-tax-cashback M3: «Налоги по чеку» under «Ещё» of an expense, the card rows, and the «Налоги» view of Operations.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const PERCENT = '[data-quick-tax-line="0"] input[aria-label="Процент"]'
const TAX_AMOUNT = '[data-quick-tax-line="0"] input[aria-label="Сумма"]'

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

async function addVat(app: App) {
  await app.type(AMOUNT, '107')
  await pickFirstCategory(app)
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('#quick-taxes') !== null`, 'the taxes field')
  await app.click('#quick-taxes')
  await app.waitFor(`return document.querySelector('[data-quick-tax-line="0"]') !== null`, 'a tax line')
  await app.type(PERCENT, '7')
  await app.waitFor(
    `return document.querySelector('${TAX_AMOUNT}')?.value.replace(/\\s/g, '') === '7'`,
    'the amount to follow the percent',
  )
}

async function saveAndOpenCard(app: App, width: 1280 | 390) {
  await app.press('Escape')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  await app.at('/money/operations', { width })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const rows = [...document.querySelectorAll('[data-tx-open]')]
     const row = rows.find((el) => /(^|\\D)107(\\D|$)/.test(el.closest('[data-tx-row], [data-tx-compact]')?.textContent ?? '') )
     if (!row) throw new Error('no row: ' + rows.slice(0, 4).map((el) => el.closest('[data-tx-row], [data-tx-compact]')?.textContent).join(' / '))
     row.click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-taxes]') !== null`, 'the taxes in the card')
}

async function checkReport(app: App, width: 1280 | 390) {
  await app.at('/money/operations?view=taxes', { width })
  await app.waitFor(`return document.querySelector('[data-taxes-total]') !== null`, 'the total')
  await app.waitFor(`return document.querySelector('[data-taxes-row]') !== null`, 'a line of the report')
  expect(await app.text('[data-taxes-rows]')).toContain('НДС')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
}

test('desktop: «Налоги по чеку» in «Ещё», the card rows and the report', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openQuickAdd(app)
  await addVat(app)
  await app.screenshot('purchase-tax-quick-add-1280')
  await saveAndOpenCard(app, 1280)
  await app.screenshot('purchase-tax-card-1280')
  expect(await app.text('[data-tx-card-taxes]')).toContain('НДС')
  await checkReport(app, 1280)
  await app.screenshot('purchase-tax-report-1280')
})

test('phone: the taxes field, the card rows and the report fit 390 px', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await openQuickAdd(app)
  await addVat(app)
  await app.screenshot('purchase-tax-quick-add-390')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
  await saveAndOpenCard(app, 390)
  await app.screenshot('purchase-tax-card-390')
  await checkReport(app, 390)
  await app.screenshot('purchase-tax-report-390')
})
