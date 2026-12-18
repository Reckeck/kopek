import { expect, test } from '../harness/app'

const ROUTE = `document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`

// Budget = one page (owner, 27.11, Q36; no `/money/plan` since Q33): a new-limit request opens on the page, a limit is
// edited in place, the rest of the plan sits in «Настроить бюджет».
test('a new-limit request opens the limits sheet on the Budget page', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.page.eval(`await ${ROUTER}.push('/money?new=limit&category=groceries'); return true`)
  await app.waitFor(`return ${ROUTE}.name === 'money'`, 'the Budget page')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
  expect(await app.exists('[data-budget-switch]')).toBe(false)
})

test('the limit button of a category panel opens the limits sheet on that category', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(
    `return document.querySelector('[data-flow-row^="category:"] [data-flow-pick]') !== null`,
    'a category row',
  )
  await app.click('[data-flow-group="flexible"] [data-flow-row^="category:"] [data-flow-pick]')
  await app.waitFor(`return document.querySelector('[data-flow-detail] [data-flow-limit]') !== null`, 'the panel')
  await app.click('[data-flow-detail] [data-flow-limit]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
})

test('the Limits button opens the limits sheet; the plan and the goals open by ?sheet=', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-bar="limits"]') !== null`, 'the limits button')
  await app.click('[data-bar="limits"]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-limits"] [data-budget-limits]') !== null`,
    'the limits',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') === null`, 'the limits closed')
  await app.page.eval(`await ${ROUTER}.push('/money?sheet=plan'); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-plan"] [data-budget-plan]') !== null`,
    'the plan',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the plan closed')
  await app.page.eval(`await ${ROUTER}.push('/money?sheet=goals'); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-goals"] [data-budget-goals]') !== null`,
    'the goals',
  )
})

test('a past month reads the same page: the note and the flow of that month, nothing expected, no per-day line', async ({
  app,
}) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-month-hero]') !== null`, 'the running month')
  expect(await app.exists('[data-budget-past]')).toBe(false)
  await app.click('[data-month-step="prev"]')
  await app.waitFor(`return document.querySelector('[data-budget-past]') !== null`, 'the read-only note')
  await app.waitFor(`return location.search.includes('month=')`, 'the month in the address')
  await app.waitFor(
    `return document.querySelector('[data-month-hero][data-hero-kind]') !== null`,
    'the hero of the month',
  )
  expect(await app.exists('[data-month-blocks] [data-flow-group="flexible"]')).toBe(true)
  expect(await app.exists('[data-hero-kind="perDay"]')).toBe(false)
  expect(await app.exists('[data-flow-status="ahead"]')).toBe(false)
})
