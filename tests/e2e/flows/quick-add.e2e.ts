import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'

async function openQuickAdd(app: App) {
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the quick add form')
  // The wallet starts on the first one, once the wallets are loaded.
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-store')?.textContent.trim() !== ''`,
    'a wallet in the field',
  )
}

/** The category is a row of chips; the first one is the most used. */
async function pickFirstCategory(app: App) {
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-category')?.parentElement?.querySelector('button[aria-pressed]') !== null`,
    'a category chip',
  )
  await app.page.eval(
    `const chip = document.querySelector('${DIALOG} #quick-category').parentElement.querySelector('button[aria-pressed]'); chip.click(); return true`,
  )
}

// The page is shared by the tests of a run: a form left open would sit over the next screen.
afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const app = document.querySelector('#app').__vue_app__; const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

const closed = (app: App) =>
  app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')

test('desktop: save validates on save, then writes and closes', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await openQuickAdd(app)
  expect(await app.exists(`${DIALOG} [data-quick-kind]`)).toBe(true)
  // The pad is for a phone only.
  expect(await app.exists(`${DIALOG} [data-amount-pad]`)).toBe(false)

  // Save stays active: an empty form says what is missing under the fields and stays open.
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-invalid]') !== null`, 'a message under the amount')
  expect(await app.exists(DIALOG)).toBe(true)

  // An expression typed inline becomes the amount.
  await app.type(AMOUNT, '1200+350*2')
  await app.press('Enter')
  await app.waitFor(
    `return document.querySelector('${AMOUNT}')?.value.replace(/\\s/g, '') === '1900'`,
    'the expression to be calculated',
  )

  await pickFirstCategory(app)
  await app.click('[data-quick-add-submit]')
  await closed(app)
})

test('desktop: kind switch shows the destination of a transfer instead of a category', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await openQuickAdd(app)
  expect(await app.exists('#quick-category')).toBe(true)
  await app.click('[data-kind="transfer"]')
  await app.waitFor(`return document.querySelector('#quick-to-store') !== null`, 'the destination wallet')
  expect(await app.exists('#quick-category')).toBe(false)
  await app.click('[data-kind="topup"]')
  await app.waitFor(`return document.querySelector('#quick-category') !== null`, 'the category of an income')
})

test('desktop: the exchange is two boxes, gave and got, with the deal rate under them', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await openQuickAdd(app)
  await app.click('[data-kind="transfer"]')
  await app.waitFor(`return document.querySelector('#quick-to-store') !== null`, 'the destination wallet')
  // A wallet of another currency turns the transfer into an exchange.
  await app.click('#quick-to-store')
  // Found and picked in one step: the picker renders its rows a frame after it opens.
  await app.waitFor(
    `const rows = [...document.querySelectorAll('[data-tree-row][aria-pressed]')].filter((row) => !row.closest('${DIALOG}') && !/₽/.test(row.textContent)); rows[0]?.click(); return rows.length > 0`,
    'a wallet of another currency in the list',
  )
  await app.waitFor(
    `return document.querySelectorAll('${DIALOG} [data-exchange-side]').length === 2`,
    'the two exchange boxes',
  )
  expect(await app.exists('#quick-got')).toBe(true)
  expect(await app.exists('#quick-category')).toBe(false)

  // An empty exchange says what is missing, above the button too.
  await app.click('[data-quick-add-submit]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-missing]') !== null`,
    'the missing-fields summary',
  )
  await app.type(AMOUNT, '1000')
  await app.type('#quick-got', '10')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-exchange-summary]') !== null`, 'the deal rate')

  // «More» opens a sheet with the rare fields of an exchange: a fee, no payee.
  await app.click('[data-quick-more]')
  await app.waitFor(`return document.querySelector('#quick-fee') !== null`, 'the fee field')
  expect(await app.exists('#quick-payee')).toBe(false)
  expect(await app.exists('#quick-network')).toBe(false)
})

test('desktop: Ctrl Enter saves and keeps the form for the next one', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await openQuickAdd(app)
  await app.type(AMOUNT, '250')
  await pickFirstCategory(app)
  await app.page.eval(
    `document.querySelector('#quick-add-form').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); return true`,
  )
  await app.waitFor(
    `return /2/.test(document.querySelector('${DIALOG} [data-dialog-body]')?.closest('[role="dialog"]')?.querySelector('h2')?.textContent ?? '')`,
    'the next one in a row',
  )
  expect(await app.value(AMOUNT)).toBe('')
  // The category stays for the next one.
  expect(await app.text('#quick-category')).not.toBe('')
  expect(await app.exists(DIALOG)).toBe(true)
})

test('phone: a sheet with the keypad that types the amount', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 390 })
  await openQuickAdd(app)
  expect(await app.exists(`${DIALOG} [data-amount-pad]`)).toBe(true)
  for (const key of ['1', '2', '+', '3']) await app.click(`${DIALOG} [data-pad-key="${key}"]`)
  await app.waitFor(
    `return document.querySelector('${AMOUNT}')?.value.replace(/\\s/g, '') === '15'`,
    'the pad to calculate 12+3',
  )
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-invalid]') !== null`, 'the category message')
  expect(await app.exists(DIALOG)).toBe(true)
})

// Owner, 28.11: in phone width a hardware keyboard (a tablet's, a narrow desktop window) still types the amount;
// only the system keyboard stays away (`inputmode="none"`), the form's keypad is the touch way in.
test('phone width: a hardware keyboard types the amount', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 390 })
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = true; return true`,
  )
  await app.waitFor(`return document.querySelector('${DIALOG} ${AMOUNT}') !== null`, 'the phone quick add')
  expect(await app.page.eval(`return document.querySelector('${DIALOG} ${AMOUNT}').inputMode`)).toBe('none')
  await app.type(`${DIALOG} ${AMOUNT}`, '250')
  await app.waitFor(`return /250/.test(document.querySelector('${DIALOG} ${AMOUNT}').value)`, 'the typed amount')
})

// Q43: «Ещё» opens the full picker inside the form's flow — under the chip row, never over the amount.
test('desktop: «Ещё» opens the full category picker below the amount', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await openQuickAdd(app)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-category') !== null`, 'the «Ещё» chip')
  // The chips stay on one row: every chip of the strip shares its top.
  const rows = await app.page.eval<number>(
    `const tops = new Set([...document.querySelectorAll('${DIALOG} [data-category-strip] > button')].map((chip) => Math.round(chip.getBoundingClientRect().top))); return tops.size`,
  )
  expect(rows).toBe(1)
  await app.click(`${DIALOG} #quick-category`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="category-select"] [data-picker-search] input') !== null`,
    'the picker with its search',
  )
  const clear = await app.page.eval<boolean>(
    `const panel = document.querySelector('[data-overlay="category-select"]').getBoundingClientRect(); const amount = document.querySelector('${AMOUNT}').getBoundingClientRect(); return panel.top >= amount.bottom || panel.bottom <= amount.top || panel.left >= amount.right`,
  )
  expect(clear).toBe(true)
  // Arrow down from the search walks the rows.
  await app.page.eval(
    `document.querySelector('[data-picker-search] input').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); return true`,
  )
  await app.waitFor(`return document.activeElement?.hasAttribute('data-category-row')`, 'a focused row')
})
