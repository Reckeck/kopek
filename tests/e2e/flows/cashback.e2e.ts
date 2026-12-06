import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'

// receipt-tax-cashback M2: the cashback rule in the account settings, the proposal in Quick add, the operation card.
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

/** Every account of the mock carries the rule 5 %, awaited after 30 days, so Quick add proposes whatever wallet it opens on. */
async function giveRules(app: App) {
  await app.page.eval(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     for (const store of mockStores) store.cashback = { percent: '5', excluded_categories: [], delay_days: 30 }
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     return true`,
  )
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

async function ruleOnTheAccountPage(app: App, width: Width) {
  const bank = await app.page.eval<string>(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     for (const store of mockStores) delete store.cashback
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     return mockStores.find((store) => store.kind === 'bank' && !store.parent_id)?.id ?? ''`,
  )
  expect(bank).not.toBe('')
  await app.at(`/stores/${bank}`, { width })
  await app.waitFor(
    `return document.querySelector('[data-account-page] [data-account-cashback]') !== null`,
    'the cashback card',
  )
  await app.waitFor(`return document.querySelector('[data-cashback-add]') !== null`, 'the empty state')
  await app.click('[data-cashback-add]')
  await app.waitFor(`return document.querySelector('[data-cashback-rule-form]') !== null`, 'the rule form')
  await app.type('#cashback-percent', '5')
  await app.type('#cashback-month-cap', '100')
  await app.type('#cashback-delay', '30')
  await app.screenshot(`cashback-rule-${width}`)
  await app.click('[data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-cashback-percent]') !== null`, 'the saved rule')
  expect(await app.text('[data-cashback-percent]')).toContain('5')
}

async function proposeAndSave(app: App, width: Width) {
  await giveRules(app)
  await app.at('/', { width })
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`, 'a wallet')
  await app.type(AMOUNT, '36')
  await pickFirstCategory(app)
  await app.waitFor(
    `return /5|Кэшбэк/.test(document.querySelector('[data-quick-cashback-chip]')?.textContent ?? '')`,
    'the chip',
  )
  await app.waitFor(
    `return /1,8|1\\.8/.test(document.querySelector('[data-quick-cashback-chip]')?.textContent ?? '')`,
    'the proposal 5 % of 36',
  )
  await app.screenshot(`cashback-quick-add-${width}`)
  expect(await app.text('[data-quick-cashback-chip]')).toContain('ожидается')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
}

async function openFirstCard(app: App, width: Width, waiting = '[data-tx-card-cashback-awaited]') {
  await app.at('/money/operations', { width })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const open = [...document.querySelectorAll('[data-tx-open]')].find((el) => /36/.test(el.parentElement?.parentElement?.textContent ?? el.textContent))
     ;(open ?? document.querySelector('[data-tx-open]')).click(); return true`,
  )
  await app.waitFor(`return document.querySelector('${waiting}') !== null`, 'the cashback in the card')
}

test('desktop: the rule is added, Quick add proposes the cashback, the card shows spent, cashback and net', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await ruleOnTheAccountPage(app, 1280)
  await proposeAndSave(app, 1280)
  await openFirstCard(app, 1280)
  await app.screenshot('cashback-card-1280')
  const card = await app.text('[data-tx-card-cashback]')
  expect(card).toContain('Потрачено')
  expect(card).toContain('Итого')
  await app.click('[data-tx-card-cashback-arrive]')
  await app.waitFor(`return document.querySelector('[data-cashback-arrived]') !== null`, 'the arrived dialog')
  await app.click('[data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-tx-card-cashback-arrived]') !== null`, 'the arrived cashback')
})

test('phone: the rule form, the chip and the card fit 390 px', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await ruleOnTheAccountPage(app, 390)
  await proposeAndSave(app, 390)
  await openFirstCard(app, 390, '[data-tx-card-cashback]')
  await app.screenshot('cashback-card-390')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
})
