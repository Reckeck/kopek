import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

/** A savings account as the emergency fund, with the demo's «Подушка безопасности» goal as the fund's goal or not. */
async function fund(app: App, tag: string, linked: boolean): Promise<{ goal: string; store: string }> {
  return app.page.eval(`${CALL}
    const goal = (await call('list_goals')).find((entry) => entry.name === 'Подушка безопасности')
    const input = { name: '${tag} Накопительный', kind: 'bank', color: '#16a34a', note: '', parent_id: null, purpose: 'savings' }
    const store = await call('create_store', { input })
    await call('emergency_fund_set', { fund: {
      target_months: 6, avg_months: 6, scope: { store_ids: [store.id], include_children: false }, goal_id: ${linked} ? goal.id : null,
    } })
    ${REFRESH}
    return { goal: goal.id, store: store.id }`)
}

async function reset(app: App, made: { goal: string; store: string }) {
  await app.page.eval(`${CALL}
    await call('emergency_fund_set', { fund: {
      target_months: 6, avg_months: 6, scope: { store_ids: [], include_children: false }, goal_id: '${made.goal}',
    } })
    await call('delete_store', { id: '${made.store}' })
    ${REFRESH}
    return true`)
}

// Budget rework W5c: the fund and the goal that is the fund are one pot; «Отложить» follows the put-aside rule.
test('the goal that is the fund shares its row: one «Подушка безопасности» pot', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await fund(app, 'W5c-a', true)
  await app.click('[data-bar="goals"]')
  await app.waitFor(`return document.querySelector('[data-pot="fund"]') !== null`, 'the fund pot')
  const names = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-pot] .font-semibold')].map((el) => el.textContent.trim())`,
  )
  expect(names.filter((name) => name === 'Подушка безопасности')).toHaveLength(1)
  expect(await app.exists(`[data-pot="goal:${made.goal}"]`)).toBe(false)
  // The goal's target is a line of the fund's row, and the goal's actions are on it.
  expect(await app.exists('[data-pot="fund"] [data-pot-goal-line]')).toBe(true)
  expect(await app.exists('[data-pot="fund"] [data-pot-top-up]')).toBe(true)

  // Unlinked in the fund's form, they are two pots again.
  await app.page.eval(`${CALL}
    const now = await call('emergency_fund_get')
    await call('emergency_fund_set', { fund: { ...now.fund, goal_id: null } })
    ${REFRESH}
    return true`)
  await app.waitFor(`return document.querySelector('[data-pot="goal:${made.goal}"]') !== null`, 'the goal pot back')
  await reset(app, made)
})

test('«Отложить» of the month shows what the rule gives each pot', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await fund(app, 'W5c-b', true)
  await app.click('[data-bar="plan"]')
  await app.waitFor(`return document.querySelector('[data-plan-pot="fund"]') !== null`, "the fund's rule line")
  await app.type('[data-plan-pot="fund"] input', '40')
  await app.click('[data-overlay="budget-plan"] button[type="submit"]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the plan applied')
  await app.click('[data-flow-group="put_aside"] [data-flow-toggle]')
  await app.waitFor(`return document.querySelector('[data-flow-row="pot:fund"]') !== null`, "the fund's row")
  const row = await app.page.eval<{ name: string; planned: number; aside: number }>(
    `${CALL} const list = await call('list_savings')
     const el = document.querySelector('[data-flow-row="pot:fund"]')
     return { name: el.querySelector('[data-flow-name]').textContent.trim(), planned: Number(list.pots[0].month_planned), aside: Number(list.put_aside) }`,
  )
  expect(row.name).toBe('Подушка безопасности')
  expect(row.planned).toBeGreaterThan(0)
  // One number: the month flow's row plans what «Копилки» says the pot gets this month.
  const flow = await app.page.eval<number>(
    `${CALL} const now = new Date(); const month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')
     const flow = await call('get_month_flow', { month, basis: 'period' })
     return Number(flow.groups.find((group) => group.kind === 'put_aside').rows.find((entry) => entry.key === 'pot:fund').planned)`,
  )
  expect(flow).toBeCloseTo(row.planned, 2)
  await reset(app, made)
})

// W7: «Что даст план» lists the fund and the goal that is the fund as one row, like «Копилки».
test('the plan’s preview has one row for the fund and its goal', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await fund(app, 'W7-a', true)
  await app.click('[data-bar="plan"]')
  await app.waitFor(
    `return document.querySelector('[data-plan-goals] [data-plan-goal-pot="fund"]') !== null`,
    "the fund's row",
  )
  expect(await app.exists(`[data-plan-goal-pot="goal:${made.goal}"]`)).toBe(false)
  const names = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-plan-goal] .truncate')].map((el) => el.textContent.trim())`,
  )
  expect(names.filter((name) => name === 'Подушка безопасности')).toHaveLength(1)
  // The row says both what the fund will cover and when its goal is reached.
  expect(await app.exists('[data-plan-goal-pot="fund"] [data-plan-goal-months]')).toBe(true)
  expect(await app.exists('[data-plan-goal-pot="fund"] [data-plan-goal-reach]')).toBe(true)
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the plan closed')
  await reset(app, made)
})
