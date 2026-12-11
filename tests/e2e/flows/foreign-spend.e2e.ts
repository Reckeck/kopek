import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'

// card-fx T6: «Оплата в другой валюте» and the cashback rule on an exchange account; Quick add follows them.
const DIALOG = '[data-overlay="quick-add"]'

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

/** The two payment cards of the account settings, scrolled into view (a phone shows only the top of the page otherwise). */
async function scrollToCards(app: App) {
  await app.page.eval(
    `document.querySelector('[data-account-cashback]').scrollIntoView({ block: 'start' }); return true`,
  )
}

async function setUp(app: App, width: Width) {
  await app.unlock({ locale: 'ru' })
  const id = await makeCard(app)
  await app.at(`/stores/${id}`, { width })
  await app.waitFor(`return document.querySelector('[data-foreign-spend-add]') !== null`, 'the empty card')
  await app.waitFor(`return document.querySelector('[data-cashback-add]') !== null`, 'the cashback card on an exchange')
  await scrollToCards(app)
  await app.screenshot(`cfx-settings-empty-${width}`)
  await app.click('[data-foreign-spend-add]')
  await app.waitFor(`return document.querySelector('[data-foreign-spend-form]') !== null`, 'the dialog')
  await app.click('#foreign-spend-currency')
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]').querySelector('input').id = 'fs-search'; return true`,
  )
  await app.type('#fs-search', 'thb')
  await app.clickText('[role="option"]', 'thb')
  await app.type('#foreign-spend-fee', '2')
  await app.screenshot(`cfx-settings-dialog-${width}`)
  await app.click('[data-form-dialog-submit]')
  await app.waitFor(`return document.querySelector('[data-foreign-spend-fee]') !== null`, 'the saved setting')
  expect(await app.text('[data-foreign-spend-currency]')).toContain('THB')
  expect(await app.text('[data-foreign-spend-fee]')).toContain('2')
  await app.waitFor(`return document.querySelector('[data-sonner-toast]') === null`, 'the toast to go', 15000)
  await scrollToCards(app)
  await app.screenshot(`cfx-settings-saved-${width}`)
  return id
}

async function quickAddOn(app: App, id: string, width: Width) {
  await app.page.eval(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     mockStores.find((store) => store.id === '${id}').cashback = { percent: '5', excluded_categories: [], delay_days: 30 }
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     localStorage.setItem('quick-add.store', '${id}'); return true`,
  )
  await app.at('/', { width })
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('Bybit')`, 'Bybit')
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-money-currency]')?.textContent.includes('THB')`,
    'the amount in THB',
  )
  await app.type('#quick-amount', '1200')
  await app.waitFor(
    `return /комиссия 2 %/.test(document.querySelector('[data-foreign-note]')?.textContent ?? '')`,
    'the fee 2 %',
  )
  await app.waitFor(`return document.querySelector('#quick-charged')?.value !== ''`, 'the proposal')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]').click(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-cashback-chip]') !== null`,
    'the cashback chip on an exchange',
  )
}

test('desktop: the setting is saved and Quick add opens in THB with that fee; an exchange has a cashback rule', async ({
  app,
}) => {
  const id = await setUp(app, 1280)
  await quickAddOn(app, id, 1280)
})

test('phone: the same at 390 px', async ({ app }) => {
  const id = await setUp(app, 390)
  await quickAddOn(app, id, 390)
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
})
