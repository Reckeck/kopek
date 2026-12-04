import { expect, test } from '../harness/app'

/** Every limit of the demo vault deleted, the queries refreshed: the Budget page of a vault without limits (Q117). */
const dropLimits = `const { call } = await import('/src/shared/api/ipc.ts')
  for (const budget of await call('list_budgets')) await call('delete_budget', { id: budget.id })
  try { localStorage.removeItem('budget.limits-invite-dismissed') } catch {}
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return true`

// Owner Q117 («Бюджет это мем»): without limits the page still shows the month, the spending by category, the
// regular payments and the invitation to set limits — not an empty screen.
test('a vault without limits shows the month, the spending rows, the regular payments and the invitation', async ({
  app,
}) => {
  await app.unlock()
  await app.page.eval(dropLimits)
  await app.at('/money')
  await app.waitFor(
    `return document.querySelector('[data-month-spending] [data-spending-row]') !== null`,
    'the spending rows',
  )
  expect(await app.exists('[data-month-hero]')).toBe(true)
  expect(await app.exists('[data-month-hero-ahead]')).toBe(true)
  expect(await app.exists('[data-month-empty]')).toBe(false)
  expect(await app.text('[data-spending-row]')).toMatch(/\d/)
  await app.waitFor(`return document.querySelector('[data-tour="plan-regular"]') !== null`, 'the regular payments')
  expect(await app.exists('[data-limits-invite]')).toBe(true)
})

test('«Set limits» of the invitation opens the limits sheet', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-limits-invite-set]') !== null`, 'the invitation')
  await app.click('[data-limits-invite-set]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
  await app.press('Escape')
})

test("a row's «Limit +» opens the limits sheet on its category", async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-spending-limit]') !== null`, 'a row with «Limit +»')
  await app.click('[data-spending-limit]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
  await app.press('Escape')
})

test('«Not now» hides the invitation', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-limits-invite-later]') !== null`, 'the invitation')
  await app.click('[data-limits-invite-later]')
  await app.waitFor(`return document.querySelector('[data-limits-invite]') === null`, 'no invitation')
  expect(await app.exists('[data-spending-row]')).toBe(true)
})
