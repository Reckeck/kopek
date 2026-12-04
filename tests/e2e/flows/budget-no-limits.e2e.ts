import { expect, test } from '../harness/app'

/** Every limit of the demo vault deleted, the queries refreshed: the Budget page of a vault without limits (Q117). */
const dropLimits = `const { call } = await import('/src/shared/api/ipc.ts')
  for (const budget of await call('list_budgets')) await call('delete_budget', { id: budget.id })
  try { localStorage.removeItem('budget.limits-invite-dismissed') } catch {}
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return true`

// Owner Q117 («Бюджет это мем»): without limits the page still shows the month, the categories with «без лимита» and the
// figures — not an empty screen; every row leads to setting its limit.
test('a vault without limits shows the figures, the categories and the actions', async ({ app }) => {
  await app.unlock()
  await app.page.eval(dropLimits)
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-category-row]') !== null`, 'the category rows')
  expect(await app.exists('[data-budget-hero]')).toBe(true)
  expect(await app.exists('[data-month-empty]')).toBe(false)
  const noLimit = await app.page.eval<number>(`return document.querySelectorAll('[data-category-no-limit]').length`)
  const rows = await app.page.eval<number>(`return document.querySelectorAll('[data-category-row]').length`)
  expect(noLimit).toBe(rows)
  expect(await app.text('[data-bar="limits"]')).toMatch(/0 of \d+ categories/)
})

test("a row's «no limit» opens the limits sheet on its category", async ({ app }) => {
  await app.unlock()
  await app.page.eval(dropLimits)
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-category-no-limit]') !== null`, 'a row without a limit')
  await app.click('[data-category-no-limit]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
  await app.press('Escape')
})

test('the limits sheet offers only flexible categories without a limit', async ({ app }) => {
  await app.unlock()
  await app.page.eval(dropLimits)
  await app.at('/money?sheet=limits')
  await app.waitFor(`return document.querySelector('[data-no-limit-row]') !== null`, 'the categories without a limit')
  const offered = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-no-limit-row]')].map((row) => row.dataset.focusRow)`,
  )
  const flexible = await app.page.eval<string[]>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const overview = await call('get_budget_overview', { month: new Date().toISOString().slice(0, 7), basis: 'period' })
     const categories = await call('list_categories')
     const parent = (key) => categories.find((entry) => entry.key === key)?.parent ?? key
     return overview.categories.map((row) => row.category_id).concat(overview.categories.map((row) => parent(row.category_id)))`,
  )
  const parentOf = await app.page.eval<Record<string, string>>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const categories = await call('list_categories')
     return Object.fromEntries(categories.map((entry) => [entry.key, entry.parent ?? entry.key]))`,
  )
  expect(offered.length).toBeGreaterThan(0)
  for (const key of offered) expect(flexible).toContain(parentOf[key] ?? key)
})
