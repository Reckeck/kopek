import { writeFileSync } from 'node:fs'

import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'

// card-fx T5: a payment entered by its price in another currency, «Списано» proposed, corrected, saved as stored.
const DIALOG = '[data-overlay="quick-add"]'
const AMOUNT = '#quick-amount'
const CHARGED = '#quick-charged'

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

/** An account paid abroad: a real USDT account with a 2,1 % conversion fee and a 2 % cashback rule; Quick add opens on it. */
async function openOnCard(app: App, width: Width) {
  const id = await makeCard(app, { feePercent: '2.1', cashbackPercent: '2' })
  await app.at('/', { width })
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('Bybit Card')`,
    'the card',
  )
  return id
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

/** The amount's currency segment: the account's own asset first, then «Другая валюта»; picks `code`. */
async function pickPriceCurrency(app: App, code: string) {
  await app.click(`${DIALOG} [data-money-currency]`)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, 'the currency picker')
  await app.page.eval(
    `document.querySelector('[role="listbox"]').closest('[data-reka-popper-content-wrapper]').querySelector('input').id = 'price-search'; return true`,
  )
  await app.type('#price-search', code)
  await app.clickText('[role="option"]', code)
}

const chargedValue = (app: App) => app.value(CHARGED)

async function saved(app: App): Promise<Transaction> {
  return app.page.eval<Transaction>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     return mockTransactions.filter((tx) => 'payment' in tx && tx.payment.meta.receipt).at(-1)`,
  )
}

async function flow(app: App, width: Width) {
  await app.unlock({ locale: 'ru' })
  await openOnCard(app, width)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-money-currency]')?.textContent.includes('USDT')`,
    'USDT',
  )
  expect(await app.exists('[data-foreign-charge]')).toBe(false)

  await pickPriceCurrency(app, 'thb')
  await app.waitFor(`return document.querySelector('${CHARGED}') !== null`, 'the «Списано» field')
  await app.screenshot(`cfx-empty-${width}`)
  expect(await chargedValue(app)).toBe('')

  await app.type(AMOUNT, '1200')
  await app.waitFor(`return document.querySelector('${CHARGED}')?.value !== ''`, 'the proposal')
  await app.waitFor(
    `return /Примерно|≈ курс/.test(document.querySelector('[data-foreign-note]')?.textContent ?? '')`,
    'the estimate line',
  )
  expect(await app.text('[data-foreign-note]')).toMatch(
    /(Примерно: курс дня .*комиссия 2,1 %|≈ курс дня .* комиссия 2,1 %)/,
  )
  expect(await app.text('[data-foreign-note]')).not.toContain('дороже рынка')
  await app.screenshot(`cfx-proposal-${width}`)
  if (width === 390) {
    const hidden = await app.page.eval<number>(
      `const pad = document.querySelector('${DIALOG} [data-amount-pad]').getBoundingClientRect()
       const save = document.querySelector('[data-quick-add-submit]').getBoundingClientRect()
       return Math.round(pad.bottom - save.top)`,
    )
    expect(hidden).toBeLessThanOrEqual(0)
    expect(await app.exists('[data-foreign-prefix]')).toBe(true)
    // 360x740: how much of the keypad the save button covers (px; 0 or less — all visible).
    await app.page.viewport(360, 740, true)
    await app.waitFor(`return window.innerWidth === 360`, 'the small phone')
    const cut = await app.page.eval<number>(
      `const pad = document.querySelector('${DIALOG} [data-amount-pad]').getBoundingClientRect()
       const save = document.querySelector('[data-quick-add-submit]').getBoundingClientRect()
       return Math.round(pad.bottom - save.top)`,
    )
    writeFileSync('/tmp/cfx-360.txt', `${cut}`)
    await app.screenshot('cfx-proposal-360')
    await app.page.viewport(390, 844, true)
    await app.waitFor(`return window.innerWidth === 390`, 'the phone again')
  }
  await pickFirstCategory(app)

  // The untouched proposal is saved as an estimate.
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  const estimate = await saved(app)
  if (!('payment' in estimate)) throw new Error('not a payment')
  expect(estimate.payment.meta.receipt).toMatchObject({ amount: '1200', currency: 'thb', estimated: true })
  expect(Number(estimate.payment.amount)).toBeGreaterThan(0)
  expect(estimate.payment.asset.symbol).toBe('USDT')

  // Corrected from the statement: the flag is gone.
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-store')?.textContent.includes('Bybit Card')`,
    'the card',
  )
  await pickPriceCurrency(app, 'thb')
  await app.type(AMOUNT, '1200')
  await app.waitFor(`return document.querySelector('${CHARGED}')?.value !== ''`, 'the proposal')
  await app.type(CHARGED, '35,20')
  await app.waitFor(
    `return /USDT = /.test(document.querySelector('[data-foreign-note]')?.textContent ?? '')`,
    'the effective rate line',
  )
  await app.screenshot(`cfx-corrected-${width}`)
  await pickFirstCategory(app)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the form to close')
  const corrected = await saved(app)
  if (!('payment' in corrected)) throw new Error('not a payment')
  expect(Number(corrected.payment.amount)).toBe(35.2)
  expect(corrected.payment.meta.receipt).toEqual({ amount: '1200', currency: 'thb' })

  // An old receipt payment opens as price + charge; saved unchanged it stays as it was.
  await app.page.eval(
    `const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
     const { txEditRequest } = await import('/src/features/transaction-create/index.ts')
     const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     const tx = mockTransactions.filter((entry) => 'payment' in entry && entry.payment.meta.receipt).at(-2)
     window.__before = JSON.stringify(tx.payment)
     openQuickAdd(txEditRequest(tx)); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-quick-edit] ${CHARGED}')?.value !== undefined`,
    'the edit form',
  )
  await app.waitFor(`return document.querySelector('${CHARGED}')?.value !== ''`, 'the charge')
  expect(await app.value(AMOUNT)).toMatch(/1\s?200/)
  await app.screenshot(`cfx-edit-${width}`)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the edit to close')
  const same = await app.page.eval<boolean>(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     const tx = mockTransactions.filter((entry) => 'payment' in entry && entry.payment.meta.receipt).at(-2)
     const before = JSON.parse(window.__before)
     return tx.payment.amount === before.amount && JSON.stringify(tx.payment.meta.receipt) === JSON.stringify(before.meta.receipt)`,
  )
  expect(same).toBe(true)
}

async function missingRate(app: App, width: Width) {
  await app.unlock({ locale: 'ru' })
  await openOnCard(app, width)
  // A currency the mock has no price for: no proposal, the field is required.
  const code = await app.page.eval<string>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const { useSettingsStore } = await import('/src/shared/store/settings.ts')
     await useSettingsStore().loadCurrencies()
     for (const code of useSettingsStore().fiatCurrencies) {
       const got = await call('convert_amount', { input: { from: 'usdt', to: code, amount: '1', at: null } })
       if (got.amount === null) return code
     }
     return ''`,
  )
  if (!code) return
  await pickPriceCurrency(app, code)
  await app.type(AMOUNT, '500')
  await app.waitFor(
    `return /Нет курса на этот день/.test(document.querySelector('[data-foreign-note]')?.textContent ?? '')`,
    'the no-rate note',
  )
  await pickFirstCategory(app)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(
    `return /Введите, сколько списано/.test(document.querySelector('[data-foreign-charge]')?.textContent ?? '')`,
    'the error',
  )
  await app.screenshot(`cfx-no-rate-${width}`)
}

test('desktop: price in baht from a USDT card, proposal, correction, estimate flag, old receipt edit', async ({
  app,
}) => {
  await flow(app, 1280)
  await missingRate(app, 1280)
})

test('phone: the same at 390 px', async ({ app }) => {
  await flow(app, 390)
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
  await missingRate(app, 390)
})
