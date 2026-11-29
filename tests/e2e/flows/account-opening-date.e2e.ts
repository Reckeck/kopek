// Owner Q97 (29.11): an account made today with money it held for months started its history today. «На дату» under
// the opening sum dates the opening, so the operations and the balance history start on that day.
import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

/** `YYYY-MM-DD` of a moment in local time. */
const localDay = (moment: Date) =>
  `${moment.getFullYear()}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`

/** The last 1 September before today, `YYYY-MM-DD`. */
function lastFirstOfSeptember(): string {
  const now = new Date()
  const year =
    now.getMonth() > 8 || (now.getMonth() === 8 && now.getDate() > 1) ? now.getFullYear() : now.getFullYear() - 1
  return `${year}-09-01`
}

test('Q97: a card with 50 000 ₽ «На дату» 1 September opens on 1 September and its history starts then', async ({
  app,
}) => {
  const day = lastFirstOfSeptember()
  await app.unlock({ locale: 'ru' })
  await app.at('/capital')
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="card"]')
  await app.type('#new-account-name', 'Q97 card')
  expect(await app.exists('[data-new-account-at]')).toBe(false)
  await app.type('#new-account-amount', '50000')
  await app.waitFor(`return document.querySelector('[data-new-account-at]') !== null`, '«На дату» under the sum')
  expect(await app.text('[data-new-account-at]')).toContain('На дату')
  await app.click('#new-account-at')
  const cell = `[data-slot="calendar-cell-trigger"][data-value="${day}"]:not([data-outside-view])`
  for (let step = 0; step < 14 && !(await app.exists(cell)); step++)
    await app.click('[data-slot="calendar-prev-button"]')
  await app.click(cell)
  await app.waitFor(`return document.querySelector('${cell}') === null`, 'the calendar closed')
  await app.screenshot('q97-new-card-at')
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new account page')
  const storeId = await app.page.eval<string>(`return location.pathname.split('/').pop()`)

  const opening = await app.page.eval<string>(
    `${IPC} const page = await call('list_transactions_page', { filter: (await import('/src/shared/lib/tx-filter.ts')).storeTxFilter('${storeId}'), offset: 0, limit: 10 });
     const tx = page.items.find((item) => JSON.stringify(item).includes('opening_balance'));
     const { txMeta } = await import('/src/shared/lib/transactions/index.ts');
     return tx ? txMeta(tx).timestamp : ''`,
  )
  expect(localDay(new Date(opening))).toBe(day)
  await app.waitFor(
    `return /1 сентября/.test(document.querySelector('[data-account-card="operations"]')?.textContent ?? '')`,
    'the opening dated 1 September',
  )

  const first = await app.page.eval<string>(
    `${IPC} return (await call('get_store_history', { storeId: '${storeId}', baseCurrency: null }))[0]?.ts ?? ''`,
  )
  expect(localDay(new Date(first))).toBe(day)
  await app.click('[data-account-balance]')
  await app.waitFor(`return document.querySelector('[data-balance-chart] svg') !== null`, 'the balance chart')
  await app.screenshot('q97-card-history')
})
