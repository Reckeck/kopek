import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

// receipt-tax-cashback M4: «Налог удержан» under «Ещё» of an income, the card rows and the «Налоги» view.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const TAX = '#quick-withheld'
const GROSS = '[data-quick-withheld] input[aria-label="Начислено"]'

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
  await app.click('[data-kind="topup"]')
  await app.waitFor(`return document.querySelector('#quick-category') !== null`, 'the category of an income')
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

async function fillWithheld(app: App) {
  await app.type(AMOUNT, '87000')
  await pickFirstCategory(app)
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('${TAX}') !== null`, 'the withheld field')
  await app.type(TAX, '13000')
  await app.waitFor(
    `return document.querySelector('${GROSS}')?.value.replace(/\\s/g, '') === '100000'`,
    'the gross to follow the tax',
  )
  await app.waitFor(
    `return /13/.test(document.querySelector('[data-quick-withheld-rate]')?.textContent ?? '')`,
    'the rate under the fields',
  )
}

async function saveAndOpenCard(app: App, width: 1280 | 390) {
  await app.press('Escape')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  await app.at('/money/operations', { width })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const row = [...document.querySelectorAll('[data-tx-open]')].find((item) => /Зарплата/.test(item.parentElement.textContent)); row.click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-withheld]') !== null`, 'the withheld tax in the card')
  expect(await app.text('[data-tx-card-withheld]')).toContain('Начислено')
  expect(await app.text('[data-tx-card-withheld]')).toContain('Пришло')
}

async function checkReport(app: App, width: 1280 | 390) {
  await app.at('/money/operations?view=taxes', { width })
  await app.waitFor(`return document.querySelector('[data-taxes-row]') !== null`, 'a line of the report')
  expect(await app.text('[data-taxes-rows]')).toContain('Налог на доход')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
}

test('desktop: «Налог удержан» in «Ещё», gross · tax · arrived in the card and the report line', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await openQuickAdd(app)
  await fillWithheld(app)
  await app.screenshot('withheld-tax-quick-add-1280')
  await saveAndOpenCard(app, 1280)
  await app.screenshot('withheld-tax-card-1280')
  await checkReport(app, 1280)
  await app.screenshot('withheld-tax-report-1280')
})

test('phone: the withheld field, the card rows and the report fit 390 px', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await openQuickAdd(app)
  await fillWithheld(app)
  await app.screenshot('withheld-tax-quick-add-390')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
  await saveAndOpenCard(app, 390)
  await app.screenshot('withheld-tax-card-390')
  await checkReport(app, 390)
  await app.screenshot('withheld-tax-report-390')
})
