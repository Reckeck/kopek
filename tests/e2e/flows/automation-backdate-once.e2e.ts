import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const CARD = `['Карта RUB'].map((name) => mockStores.find((store) => store.name === name))[0]
  ?? mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')`
const overlays = `return [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

// Q109 (owner 29.11): «А можно ли повторно создать операцию задним числом?» — no. A salary whose payday already has a
// done run: «Задним числом…» shows that day «уже записано» and does not let pick it; forcing the run over IPC is refused.
test('a payday already recorded cannot be back-dated again', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [id, day] = await app.page.eval<[string, string]>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultPayout('salary', 'Зарплата Q109', 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
    const made = (await call('create_automation', { input: salaryInput(draft) })).id
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id: made, from } })
    const last = missed[missed.length - 1]
    const report = await call('run_workflow_as_of', { input: { id: made, at: last.at } })
    const wait = (await call('list_workflow_waits')).find((entry) => entry.run_id === report.run.id)
    await call('answer_workflow_wait', { input: { id: wait.id, yes: true } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return [made, last.date]`)

  const refused = await app.page.eval<string>(`${CALL}
    try {
      await call('run_workflow_as_of', { input: { id: ${JSON.stringify(id)}, at: new Date('${day}T12:00').toISOString() } })
      return 'created'
    } catch (error) { return String(error?.message ?? error) }`)
  expect(refused).toMatch(/as_of_already/)

  await app.at(`/automations?edit=${id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
  await app.click('[data-automation-editor-head] button[aria-haspopup="menu"]')
  await app.clickText('[role="menuitem"]', '^Задним числом')
  await app.waitFor(`${overlays}.includes('automation-backdate')`, 'the back-dated run dialog')
  await app.click('[data-backdate-from]')
  const cell = `[data-slot="calendar-cell-trigger"][data-value="${day}"]:not([data-outside-view])`
  const shownMonth = `return document.querySelector('[data-slot="calendar-cell-trigger"]:not([data-outside-view])')?.dataset.value?.slice(0, 7) ?? ''`
  for (let step = 0; step < 4 && !(await app.exists(cell)); step++) {
    const later = day.slice(0, 7) > (await app.page.eval<string>(shownMonth))
    await app.click(later ? '[data-slot="calendar-next-button"]' : '[data-slot="calendar-prev-button"]')
  }
  await app.waitFor(
    `const el = document.querySelector('${cell}'); return el?.hasAttribute('data-disabled') && el.dataset.dayNote === 'уже записано'`,
    'the recorded day disabled «уже записано»',
  )
})

// Q118 (owner 30.11): a day whose back-dated operation was deleted is free again — «Задним числом» asks once more.
test('a payday whose operation was deleted can be back-dated again', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const outcome = await app.page.eval<string>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = ${CARD}
    const draft = { ...defaultPayout('salary', 'Зарплата Q118', 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
    const made = (await call('create_automation', { input: salaryInput(draft) })).id
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id: made, from } })
    const last = missed[missed.length - 1]
    const report = await call('run_workflow_as_of', { input: { id: made, at: last.at } })
    const wait = (await call('list_workflow_waits')).find((entry) => entry.run_id === report.run.id)
    const booked = await call('answer_workflow_wait', { input: { id: wait.id, yes: true } })
    const { txId } = await import('/src/shared/lib/transactions/index.ts')
    if (!booked.transactions.length) return 'nothing booked'
    for (const tx of booked.transactions) await call('delete_transaction', { id: txId(tx) })
    const again = await call('run_workflow_as_of', { input: { id: made, at: last.at } })
    return again.run.id ? 'asked' : 'nothing'`)
  expect(outcome).toBe('asked')
})
