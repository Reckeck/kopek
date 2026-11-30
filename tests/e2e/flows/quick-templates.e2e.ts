// T85 (spec redesign-b B13, B14, BQ11): a template «Аванс» for the first half of the previous month is made from quick
// add's «Шаблоны»; its chip says the period and a tap fills the form, which saves through the template.
import { afterEach } from 'vitest'

import { connect, expect, test } from '../harness/app'
import { TRANSACTIONS } from '../harness/in-page'

const DIALOG = '[data-overlay="quick-add"]'
const SHEET = '[data-overlay="quick-templates"]'
const DEMO = TRANSACTIONS
const OPEN = `const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'));`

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

test('«Аванс» for the 1st half of last month: made in «Шаблоны», its chip fills the form and saves', async ({
  app,
}) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.page.eval(`${DEMO} ${OPEN}
    openQuickAdd({ kind: 'topup', category: 'salary', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.click(`${DIALOG} [data-templates-manage]`)
  await app.click(`${SHEET} [data-template-new]`)
  await app.type('#template-name', 'Аванс')
  await app.type('#template-amount', '40000')
  // «За что»: «свой» — a half, one back from the money date's, the first one.
  await app.click(`${SHEET} [data-period-rule-choice]`)
  await app.clickText('[data-overlay="option-picker"] button', '^Custom')
  // The custom rows render after the choice and its list closes.
  await app.waitFor(
    `return document.querySelector('[data-overlay="option-picker"]') === null && document.querySelector('${SHEET} [data-period-rule-offset]') !== null`,
    'the custom rows',
  )
  await app.clickText(`${SHEET} [data-slot="option-picker"]`, '^Count by')
  await app.clickText('[data-overlay="option-picker"] button', '^Half')
  await app.click(`${SHEET} [data-period-rule-offset]`)
  await app.clickText('[data-overlay="option-picker"] button', '^-1')
  await app.clickText(`${SHEET} [data-slot="option-picker"]`, '^Which half')
  await app.clickText('[data-overlay="option-picker"] button', '^1st')
  await app.click(`${SHEET} [data-template-save]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-template-row="Аванс"]') !== null`,
    'the template in the list',
  )

  // Closing the sheet, the chip names the period its rule gives on 5 Nov.
  await app.press('Escape')
  await app.waitFor(
    `return /Аванс · for Oct 1–15/.test(document.querySelector('${DIALOG} [data-template-chip="Аванс"]')?.textContent ?? '')`,
    'the template chip with its period',
  )
  await app.page.eval(`${DEMO} ${OPEN}
    openQuickAdd({ kind: 'topup', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.click(`${DIALOG} [data-template-chip="Аванс"]`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-amount')?.value.replace(/\\D/g, '') === '40000' &&
      /for Oct 1–15/.test(document.querySelector('${DIALOG} [data-period-chip]')?.textContent ?? '')`,
    'the form filled by the template',
  )
  // Another money date: the chip follows the template's rule (the first half of the month before today).
  const today = new Date()
  const previous = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const start = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}-01`
  const label = `for ${previous.toLocaleString('en', { month: 'short' })} 1–15`
  await app.click(`${DIALOG} [data-date-chip="today"]`)
  await app.waitFor(
    `return (document.querySelector('${DIALOG} [data-period-chip]')?.textContent ?? '').includes('${label}')`,
    'the period of the new date',
  )
  const before = await app.page.eval<number>(`${DEMO} return mockTransactions.length`)
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')
  const saved = JSON.parse(
    await app.page.eval<string>(`${DEMO}
      const tx = mockTransactions.find((entry) => entry.topup?.amount === '40000' && entry.topup.meta.period?.start === '${start}')
      return JSON.stringify({ count: mockTransactions.length, categories: tx?.topup.meta.categories, period: tx?.topup.meta.period })`),
  )
  expect(saved.count).toBe(before + 1)
  expect(saved.categories).toEqual(['salary'])
  expect(saved.period).toEqual({ kind: 'half', start, end: start.replace(/01$/, '15') })
})
