import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const PANEL = '[data-goal="remind"]'

// Q116 step B: «Напомнить» saves a reminder and opens it again in the same form.
test('«Напомнить» goal form: text required, a reminder saved and edited in place (Q116)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=remind', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-remind-text]') !== null`, 'the remind form')

  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `return document.querySelector('${PANEL} [data-goal-remind-text][aria-invalid="true"]') !== null`,
    'the text marked',
  )

  await app.type('#goal-remind-text', 'Продлить страховку Q116')
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} return (await call('list_reminders')).some((item) => item.text === 'Продлить страховку Q116')`,
    'the reminder saved',
  )
  const id = await app.page.eval<string>(
    `${CALL} return (await call('list_reminders')).find((item) => item.text === 'Продлить страховку Q116').id`,
  )
  await app.at(`/automations?edit=${id}&kind=reminder`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${PANEL} [data-goal-remind-text]')?.value === 'Продлить страховку Q116'`,
    'the same form, filled',
  )
  expect(await app.exists('[role="dialog"]')).toBe(false)
})
