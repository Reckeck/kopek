// T80 (spec redesign-b B6): «Разнести по месяцам» in quick add — even shares come from `preview_spread`, manual shares
// that do not add up say what is left and are not taken.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'
import { TRANSACTIONS } from '../harness/in-page'

const DIALOG = '[data-overlay="quick-add"]'
const DEMO = TRANSACTIONS
const OPEN = `const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'));`
const storedSpread = (note: string) =>
  `${DEMO} const tx = mockTransactions.find((entry) => entry.payment?.meta.comment === '${note}');
  return tx ? JSON.stringify({ period: tx.payment.meta.period ?? null, spread: tx.payment.meta.spread ?? null }) : ''`
const closed = (app: App, what: string) =>
  app.waitFor(`return document.querySelector('${what}') === null`, `${what} to close`)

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

/** Quick add of an expense of `amount` on 5 Nov 2026 for the period of `kind` around that day. */
async function expenseFor(app: App, note: string, amount: string, kind: 'year' | 'quarter') {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.page.eval(`${DEMO} ${OPEN}
    openQuickAdd({ kind: 'payment', category: 'groceries', amount: '${amount}', note: '${note}', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.click(`${DIALOG} [data-period-chip]`)
  await app.click(`[data-period-kind="${kind}"]`)
  await app.click('[data-period-done]')
  // The period popover hands the focus back to its chip as it leaves; a spread sheet opened before that reads the
  // focus move as a click outside and closes again (CI on PR #297: no rows, no sheet).
  await closed(app, '[data-period-panel]')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-spread-chip]') !== null`, 'the spread chip')
  await app.click(`${DIALOG} [data-spread-chip]`)
  await app.waitFor(`return document.querySelector('[data-spread-editor]') !== null`, 'the spread sheet')
}

test('a 12 000 yearly insurance spread evenly gives 1 000 to each month', async ({ app }) => {
  await expenseFor(app, 'T80 even', '12000', 'year')
  await app.waitFor(
    `const rows = [...document.querySelectorAll('[data-spread-month]')];
     return rows.length === 12 && rows.every((row) => row.lastElementChild?.textContent.replace(/\\D/g, '') === '1000')`,
    'twelve shares of 1 000 from the core',
  )
  await app.click('[data-spread-done]')
  await closed(app, '[data-spread-editor]')
  await app.click('[data-quick-add-submit]')
  await closed(app, DIALOG)
  const stored = JSON.parse(await app.page.eval<string>(storedSpread('T80 even')))
  expect(stored.period).toEqual({ kind: 'year', start: '2026-01-01', end: '2026-12-31' })
  expect(stored.spread.mode).toBe('even')
  expect(stored.spread.shares).toHaveLength(12)
  expect(stored.spread.shares.every((share: MonthShare) => Number(share.amount) === 1000)).toBe(true)
})

test('manual shares that leave a rest are refused with the message, then saved once they add up', async ({ app }) => {
  await expenseFor(app, 'T80 manual', '9000', 'quarter')
  await app.click('[data-spread-mode="manual"]')
  await app.waitFor(
    `return document.querySelector('#spread-share-0')?.value.replace(/\\D/g, '') === '3000'`,
    'rows from the core',
  )
  await app.type('#spread-share-0', '1000')
  await app.click('[data-spread-done]')
  await app.waitFor(
    `const text = document.querySelector('[data-spread-error]')?.textContent ?? '';
     return /do not add up|не складываются/.test(text) && /2[,\\s]000\\D/.test(text)`,
    'the rest under the shares',
  )
  expect(await app.exists('[data-spread-editor]')).toBe(true)
  await app.type('#spread-share-0', '3000')
  await app.click('[data-spread-done]')
  await closed(app, '[data-spread-editor]')
  await app.click('[data-quick-add-submit]')
  await closed(app, DIALOG)
  const stored = JSON.parse(await app.page.eval<string>(storedSpread('T80 manual')))
  expect(stored.spread).toEqual({
    mode: 'manual',
    shares: [
      { month: '2026-10', amount: '3000' },
      { month: '2026-11', amount: '3000' },
      { month: '2026-12', amount: '3000' },
    ],
  })
})

test('«Изменить» shows the saved spread, takes a changed share, and drops it when the period changes', async ({
  app,
}) => {
  await expenseFor(app, 'T80 edit', '9000', 'quarter')
  await app.waitFor(`return document.querySelectorAll('[data-spread-month]').length === 3`, 'three months')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-spread-month]')].every((row) => row.lastElementChild?.textContent.replace(/\\D/g, '') === '3000')`,
    'even shares',
  )
  await app.click('[data-spread-done]')
  await closed(app, '[data-spread-editor]')
  await app.click('[data-quick-add-submit]')
  await closed(app, DIALOG)

  const edit = async () => {
    await app.page.eval(`${DEMO} ${OPEN}
      const { txEditRequest } = await import(urlOf('features/transaction-create/lib/quick-request.ts'))
      openQuickAdd(txEditRequest(mockTransactions.find((entry) => entry.payment?.meta.comment === 'T80 edit')))
      return true`)
    await app.waitFor(
      `return document.querySelector('${DIALOG} [data-quick-edit] [data-spread-chip]') !== null`,
      'the spread line',
    )
  }
  // The saved spread is on its line; a share typed by hand is saved as a manual spread.
  await edit()
  await app.waitFor(
    `return /3/.test(document.querySelector('${DIALOG} [data-spread-chip]')?.textContent ?? '') && /Evenly|Поровну/.test(document.querySelector('${DIALOG} [data-spread-chip]')?.textContent ?? '')`,
    'the saved even spread on its line',
  )
  await app.click(`${DIALOG} [data-spread-chip]`)
  await app.waitFor(`return document.querySelector('[data-spread-editor]') !== null`, 'the spread sheet')
  await app.click('[data-spread-mode="manual"]')
  await app.waitFor(
    `return document.querySelector('#spread-share-0')?.value.replace(/\\D/g, '') === '3000'`,
    'the shares to type',
  )
  await app.type('#spread-share-0', '5000')
  await app.type('#spread-share-1', '1000')
  await app.click('[data-spread-done]')
  await closed(app, '[data-spread-editor]')
  await app.click('[data-quick-add-submit]')
  await closed(app, DIALOG)
  expect(JSON.parse(await app.page.eval<string>(storedSpread('T80 edit'))).spread).toEqual({
    mode: 'manual',
    shares: [
      { month: '2026-10', amount: '5000' },
      { month: '2026-11', amount: '1000' },
      { month: '2026-12', amount: '3000' },
    ],
  })

  // Another period: the spread is dropped and the line goes.
  await edit()
  await app.click(`${DIALOG} [data-period-chip]`)
  await app.click('[data-period-preset="prev_month"]')
  await app.waitFor(`return document.querySelector('${DIALOG} [data-spread-chip]') === null`, 'the spread line to go')
  await app.click('[data-quick-add-submit]')
  await closed(app, DIALOG)
  expect(JSON.parse(await app.page.eval<string>(storedSpread('T80 edit')))).toEqual({
    period: { kind: 'month', start: '2026-10-01', end: '2026-10-31' },
    spread: null,
  })
})
