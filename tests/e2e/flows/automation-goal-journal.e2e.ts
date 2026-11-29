import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** The salary repeat booked once now, as the scheduler would: its run leads to the operation. */
const paySalary = `${CALL}
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  const salary = (await call('list_automations')).find((entry) => entry.name === 'Зарплата')
  await call('run_automation', { id: salary.id })
  await queryClient.resetQueries()
  return salary.id`

// Owner 30.11: the journal rows of the goal form open their run like the journal page.
test('the goal form’s journal rows open: a booked run opens its operation (Q116)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/')
  const id = await app.page.eval<string>(paySalary)
  await app.at(`/automations?edit=${id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-goal-run-link]') !== null`, 'the journal rows')

  expect(await app.exists('[data-goal-run-link="tx"]')).toBe(true)
  await app.click('[data-goal-run-link="tx"]')
  await app.waitFor(`return document.querySelector('[data-tx-card-origin]') !== null`, 'the operation card of the run')
})
