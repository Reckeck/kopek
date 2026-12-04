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

test('the pencil of a category row opens the limits sheet', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-budget-row] [data-budget-edit]') !== null`, 'a limit row')
  await app.click('[data-budget-row] [data-budget-edit]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') !== null`, 'the limits sheet')
})

test('«Настроить бюджет» opens the limits sheet; the plan and the goals open by ?sheet=', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-budget-settings]') !== null`, 'the settings button')
  await app.click('[data-budget-settings]')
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

test('a past month reads only: no pencil, no regular payments or goals', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-budget-edit]') !== null`, 'the running month')
  await app.click('[data-month-step="prev"]')
  await app.waitFor(`return document.querySelector('[data-budget-past]') !== null`, 'the read-only note')
  await app.waitFor(`return document.querySelector('[data-budget-row]') !== null`, 'the limits')
  await app.waitFor(`return document.querySelector('[data-budget-edit]') === null`, 'no pencil')
  expect(await app.exists('[data-regular-row]')).toBe(false)
  expect(await app.exists('[data-goal-row]')).toBe(false)
})
