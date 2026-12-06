// Owner Q101 (29.11): a past calendar day showed its spending but the day's panel said «В этот день операций нет».
// Every day with spending lists what makes the sum, and «Операции дня N» agrees with the cell.
import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

test('Q101: a past day with spending lists its operations in the day panel', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  // Date-proof: yesterday's month, so on the 1st the calendar shows the month that has past days.
  const monthKey = await app.page.eval<string>(
    `const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
     return yesterday.getFullYear() + '-' + String(yesterday.getMonth() + 1).padStart(2, '0')`,
  )
  await app.at(`/money/operations?view=calendar&month=${monthKey}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-calendar-cell]') !== null`, 'the calendar')

  const mismatches = await app.page.eval<string[]>(
    `${IPC} const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts');
     const today = new Date(); const pad = (value) => String(value).padStart(2, '0');
     const todayKey = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
     const month = await call('get_calendar', { month: '${monthKey}' });
     const out = [];
     for (const day of month.days.filter((entry) => entry.date <= todayKey && Number(entry.spent) > 0)) {
       const rows = await call('list_transactions', { filter: emptyTxFilter({ from: day.date, to: day.date }) });
       if (rows.length === 0 || rows.length !== day.tx_count) out.push(day.date + ' ' + day.spent + ' ' + rows.length + '/' + day.tx_count);
     }
     return out`,
  )
  expect(mismatches).toEqual([])

  const day = await app.page.eval<string>(
    `${IPC} const today = new Date(); const pad = (value) => String(value).padStart(2, '0');
     const todayKey = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
     const month = await call('get_calendar', { month: '${monthKey}' });
     return month.days.filter((entry) => entry.date < todayKey && Number(entry.spent) > 0).at(-1)?.date ?? ''`,
  )
  expect(day).not.toBe('')
  await app.click(`[data-calendar-cell][data-date="${day}"]`)
  await app.waitFor(
    `return document.querySelector('[data-calendar-day-panel] [data-tx-open]') !== null`,
    'the day operations',
  )
  const count = await app.page.eval<number>(
    `return document.querySelectorAll('[data-calendar-day-panel] [data-tx-open]').length`,
  )
  expect(count).toBeGreaterThan(0)
  // The feed shows ten rows before «Показать ещё»; its count is the whole day.
  const total = Number(await app.text('[data-calendar-day-panel] [data-feed-count]'))
  expect(Math.min(total, 10)).toBe(count)

  // A row's card takes the day panel's place; closing it brings the day back (budget rework, W1).
  await app.click('[data-calendar-day-panel] [data-tx-open]')
  await app.waitFor(
    `return document.querySelector('[data-detail-panel][data-overlay="tx-card"]') !== null`,
    'the card in the panel',
  )
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/operations')
  await app.click('[data-tx-card-close]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="tx-card"]') === null && document.querySelector('[data-calendar-day-panel] [data-tx-open]') !== null`,
    'the day panel again',
  )
  await app.screenshot('q101-calendar-day-ops')
})
