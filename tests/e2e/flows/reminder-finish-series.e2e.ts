// Reminders: the sheet of a repeating reminder has «Закончить серию»: it stops repeating and is done (the command
// finish_reminder_series); a one-off reminder has no such button.
import { test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const finished = (TEXT: string) =>
  `${CALL} const row = (await call('list_reminders')).find((item) => item.text === ${JSON.stringify(TEXT)}); return Boolean(row) && row.repeat === null && row.done`

for (const width of [1280, 390] as const) {
  const TEXT = `Платить за зал ${width}`
  test(`a repeating reminder is finished at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/regular?view=reminders', { width })
    await app.page.eval(`${CALL}
      const due = new Date(Date.now() + 2 * 86400000).toISOString()
      await call('create_reminder', { input: { text: ${JSON.stringify(TEXT)}, due_at: due, repeat: { every: 1, unit: 'month' }, pay: null } })
      const provides = document.querySelector('#app').__vue_app__._context.provides
      const client = Reflect.ownKeys(provides).map((key) => provides[key]).find((value) => typeof value?.setQueryData === 'function')
      await client.invalidateQueries({ queryKey: ['reminders'] })
      return true`)
    await app.waitFor(
      `return [...document.querySelectorAll('[data-reminder-row]')].some((row) => row.textContent.includes(${JSON.stringify(TEXT)}))`,
      'the row',
    )
    await app.clickText('[data-reminder-row] button', TEXT)
    await app.waitFor(
      `return document.querySelector('[data-reminder-finish-series]') !== null`,
      'the button in the sheet',
    )
    await app.screenshot(`reminder-finish-series-${width}`)
    await app.click('[data-reminder-finish-series]')
    await app.waitFor(finished(TEXT), 'the series is finished')
    await app.waitFor(`return document.querySelector('[data-reminder-finish-series]') === null`, 'the sheet closes')
  })
}
