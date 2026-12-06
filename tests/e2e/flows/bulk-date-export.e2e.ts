// Boards 372710 / 1132174: picked operations move to another day at once (each keeps its time, «Отменить» puts them
// back) and go out as CSV with «Экспорт».
import { type App, expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`

const stampsOf = (app: App, ids: string[]) =>
  app.page.eval<string[]>(`${IPC}
    const list = await call('list_transactions', {})
    return ${JSON.stringify(ids)}.map((id) => list.find((entry) => entry.payment?.meta.id === id).payment.meta.timestamp)`)

async function pickTwo(app: App): Promise<string[]> {
  const ids = await app.page.eval<string[]>(`${IPC}
    const today = new Date().toDateString()
    return (await call('list_transactions', {}))
      .filter((entry) => 'payment' in entry && new Date(entry.payment.meta.timestamp).toDateString() !== today)
      .map((entry) => entry.payment.meta.id)`)
  const [from, to] = await app.page.eval<[string, string]>(`
    const day = (at) => at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0')
    const now = new Date()
    return [day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 45)), day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))]`)
  await app.at(`/money/operations?from=${from}&to=${to}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-row]') !== null`, 'the rows')
  const shown = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-tx-row]')].filter((row) => row.querySelector('[data-tx-select]')).map((row) => row.dataset.txRow).filter((id) => ${JSON.stringify(ids)}.includes(id)).slice(0, 2)`,
  )
  expect(shown.length).toBe(2)
  for (const id of shown) await app.click(`[data-tx-row="${id}"] [data-tx-select]`)
  await app.waitFor(`return /2/.test(document.querySelector('[data-tx-bulk-count]')?.textContent ?? '')`, 'two picked')
  return shown
}

test('picked operations move to one day and come back with «Отменить»', async ({ app }) => {
  await app.unlock()
  const shown = await pickTwo(app)
  const before = await stampsOf(app, shown)
  await app.screenshot('bulk-bar-1280')
  await app.click('[data-tx-bulk-date]')
  await app.page.eval(`document.querySelector('button[type=submit][form=bulk-date-form]').click(); return true`)
  await app.waitFor(`return document.querySelector('[data-tx-bulk]') === null`, 'the pick clears')
  const after = await stampsOf(app, shown)
  const today = new Date().toDateString()
  expect(after.every((stamp) => new Date(stamp).toDateString() === today)).toBe(true)
  expect(after.map((stamp) => new Date(stamp).getMinutes()).sort()).toEqual(
    before.map((stamp) => new Date(stamp).getMinutes()).sort(),
  )
  await app.page.eval(`${IPC}
    const changes = ${JSON.stringify(shown)}.map((id, index) => ({ id, timestamp: ${JSON.stringify(before)}[index] }))
    await call('set_transaction_dates', { changes }); return true`)
  expect(await stampsOf(app, shown)).toEqual(before.map((stamp) => new Date(stamp).toISOString()))
})

test('picked operations export as CSV', async ({ app }) => {
  await app.unlock()
  await pickTwo(app)
  await app.click('[data-tx-bulk-export]')
  await app.waitFor(`return document.body.textContent.includes('CSV')`, 'the saved toast')
})

test('the export sheet offers the operations’ files as a zip, only for the list', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/operations', { width: 1280 })
  await app.click('[data-tx-export]')
  await app.waitFor(`return Boolean(document.querySelector('[data-export-files] [role=switch]'))`, 'the zip switch')
  expect(await app.text('[data-export-files]')).toContain('архив zip')
  await app.click('#tx-export-files')
  await app.waitFor(
    `return document.querySelector('#tx-export-files')?.getAttribute('data-state') === 'checked'`,
    'the switch turns on',
  )
  await app.click('#tx-export-categories')
  await app.waitFor(
    `return document.querySelector('#tx-export-files')?.hasAttribute('disabled')`,
    'off for the summary',
  )
  await app.screenshot('export-zip-1280')
})
