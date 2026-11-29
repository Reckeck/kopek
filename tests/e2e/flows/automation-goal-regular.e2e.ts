import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const PANEL = '[data-goal="regular"]'

// Q116 step B: «Регулярный» saves a repeat with the human name, «Удалить» in «⋯» removes it with undo.
test('«Регулярный» goal form: errors under fields, a repeat with a human name, edit in the same form (Q116)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-kind]') !== null`, 'the regular form')

  // Rule 13: save stays active, a missing sum is said under its field.
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `return document.querySelector('${PANEL} [aria-invalid="true"]') !== null`,
    'the missing sum marked',
  )

  await app.type('#goal-regular-amount', '99')
  await app.click(`${PANEL} [data-category-strip] button`)
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  expect(name).toMatch(/99/)
  expect(name).toMatch(/-го$/)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} const list = await call('list_automations'); return list.some((item) => item.name === ${JSON.stringify(name)})`,
    'the repeat saved',
  )
  const saved = await app.page.eval<{ id: string; day: number }>(
    `${CALL} const item = (await call('list_automations')).find((entry) => entry.name === ${JSON.stringify(name)}); return { id: item.id, day: item.schedule.monthly?.day ?? 0 }`,
  )
  expect(saved.day).toBeGreaterThan(0)

  // D6: the row opens the same form, prefilled, with the next date and the journal.
  await app.at(`/automations?edit=${saved.id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-runs]') !== null`, 'the editor with its runs')
  expect(await app.page.eval<string>(`return document.querySelector('#goal-regular-amount').value`)).toContain('99')
  await app.waitFor(
    `return /\\S/.test(document.querySelector('${PANEL} [data-goal-next]').textContent)`,
    'the next date',
  )
})
