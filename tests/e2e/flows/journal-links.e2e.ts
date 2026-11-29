import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const overlays = `[...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

/** A salary made today with its missed paydays of the last two months caught up: the questions' ids and the runs. */
async function caughtUp(app: App, name: string): Promise<{ id: string; waits: string[]; runs: string[] }> {
  return app.page.eval(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')
    const draft = { ...defaultPayout('salary', ${JSON.stringify(name)}, 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
    const id = (await call('create_automation', { input: salaryInput(draft) })).id
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id, from } })
    const reports = await call('catch_up_workflow', { input: { id, ats: missed.map((item) => item.at) } })
    const waits = (await call('list_workflow_waits'))
      .filter((wait) => wait.kind === 'confirm' && wait.workflow_id === id)
      .sort((left, right) => left.as_of.localeCompare(right.as_of))
      .map((wait) => wait.id)
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return { id, waits, runs: reports.map((report) => report.run.id) }`)
}

const rowsOf = (name: string) =>
  `[...document.querySelectorAll('[data-journal-row]')].filter((el) => el.textContent.includes(${JSON.stringify(name)}))`

// Q84 (owner 29.11): a «Нет» answer and an undone catch-up leave rows in the journal with their status; a run that
// booked an operation opens that operation's card.
test('the journal keeps skipped and cancelled runs and a booked run opens its operation', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const salary = await caughtUp(app, 'Премия Q84')
  expect(salary.waits.length).toBeGreaterThanOrEqual(2)
  await app.page.eval(`${CALL}
    await call('answer_workflow_wait', { input: { id: ${JSON.stringify(salary.waits[0])}, yes: false } })
    await call('answer_workflow_wait', { input: { id: ${JSON.stringify(salary.waits[1])}, yes: true, amount: '90000' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)

  await app.at('/automations/journal?show=skipped', { width: 1280 })
  await app.waitFor(
    `return ${rowsOf('Премия Q84')}.some((el) => el.textContent.includes('пропущено — вы ответили «нет»'))`,
    'the skipped row',
  )

  const undone = await caughtUp(app, 'Аванс Q84')
  await app.page.eval(`${CALL}
    await call('undo_backdated_runs', { runIds: ${JSON.stringify(undone.runs)} })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.waitFor(
    `const rows = ${rowsOf('Аванс Q84')}
    return rows.length === ${undone.runs.length} && rows.every((el) => el.dataset.journalRow === 'cancelled' && el.textContent.includes('отменено'))`,
    'the cancelled rows',
  )

  await app.at('/automations/journal?show=done', { width: 1280 })
  const booked = `${rowsOf('Премия Q84')}.find((el) => el.dataset.journalLink === 'tx')`
  await app.waitFor(`return Boolean(${booked})`, 'the booked row')
  await app.page.eval(`${booked}.click(); return true`)
  await app.waitFor(`return ${overlays}.includes('tx-card')`, 'the operation card')
  expect(await app.page.eval<string>(`return location.search`)).toContain('open=tx')
})
