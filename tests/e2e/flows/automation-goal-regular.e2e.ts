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

// Q120 (owner 30.11): «Куда и кому» — a regular transfer goes to a person too: 30 000 ₽ to mom every month.
test('«Регулярный» transfer to a contact: «Куда / кому» → «Люди и компании», saved, listed, prefilled (Q120)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-kind]') !== null`, 'the regular form')
  await app.click(`${PANEL} [data-goal-kind] [data-kind="transfer"]`)
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-to]') !== null`, 'the «Куда / кому» row')
  await app.type('#goal-regular-amount', '30000')

  await app.click(`${PANEL} [data-goal-to]`)
  const PICKER = '[data-overlay="store-select"]'
  await app.waitFor(
    `return document.querySelector('${PICKER} [data-side-contacts] [data-contact-pick="mock-contact-mom"]') !== null`,
    'the people in the picker',
  )
  await app.click(`${PICKER} [data-side-contacts] [data-contact-pick="mock-contact-mom"]`)
  await app.waitFor(
    `return document.querySelector('${PANEL} [data-goal-to][data-transfer-contact="mock-contact-mom"]') !== null`,
    'the person in the row',
  )
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  expect(name).toMatch(/^Маме · 30/)
  expect(name).toMatch(/-го$/)

  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} const list = await call('list_automations'); return list.some((item) => item.name === ${JSON.stringify(name)})`,
    'the repeat saved',
  )
  const saved = await app.page.eval<{ id: string; to: unknown }>(
    `${CALL} const item = (await call('list_automations')).find((entry) => entry.name === ${JSON.stringify(name)});
    return { id: item.id, to: item.template.transfer?.to ?? null }`,
  )
  expect(saved.to).toEqual({ contact: { contact_id: 'mock-contact-mom', account_id: null } })

  // Listed in «Мои» (the row shows its name), and a run books a transfer to that person.
  await app.waitFor(`return document.querySelector('main')?.textContent.includes(${JSON.stringify(name)})`, 'the row')
  await app.waitFor(
    `${CALL} return (await call('list_my_automations')).some((item) => item.id === ${JSON.stringify(saved.id)})`,
    'listed',
  )
  const booked = await app.page.eval<unknown>(
    `${CALL} const tx = await call('run_automation', { id: ${JSON.stringify(saved.id)} }); return tx.transfer?.to ?? null`,
  )
  expect(booked).toEqual({ contact: { contact_id: 'mock-contact-mom', account_id: null } })

  await app.at(`/automations?edit=${saved.id}&kind=repeat`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${PANEL} [data-goal-to][data-transfer-contact="mock-contact-mom"]') !== null`,
    'the editor prefilled with the person',
  )
  expect(await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-to]').textContent`)).toContain(
    'Мама',
  )
})
