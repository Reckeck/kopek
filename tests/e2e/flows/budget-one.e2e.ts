import { expect, test } from '../harness/app'

const ROUTE = `document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`

// Budget = one page (owner, 27.11, Q36): the old plan address lands on the page with its query, a limit is edited in
// place, the rest of the plan sits in «Настроить бюджет».
test('the old plan address redirects to the Budget page and keeps its new-limit request', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.page.eval(`await ${ROUTER}.push('/money/plan?new=limit&category=groceries'); return true`)
  await app.waitFor(`return ${ROUTE}.name === 'money'`, 'the Budget page')
  await app.waitFor(`return document.querySelector('[data-overlay="limit"]') !== null`, 'the limit editor')
  expect(await app.exists('[data-budget-switch]')).toBe(false)
})

test('a category row edits its limit in place', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-budget-row] [data-budget-edit]') !== null`, 'a limit row')
  await app.click('[data-budget-row] [data-budget-edit]')
  await app.waitFor(`return document.querySelector('[data-overlay="limit"]') !== null`, 'the limit editor')
})

test('«Настроить бюджет» lists the plan settings and opens a part in the same sheet', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-budget-settings]') !== null`, 'the settings button')
  await app.click('[data-budget-settings]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-settings"] [data-budget-settings-list]') !== null`,
    'the list',
  )
  for (const part of ['limits', 'envelopes', 'fund', 'carry', 'goals', 'settings'])
    expect(await app.exists(`[data-budget-settings-part="${part}"]`)).toBe(true)
  await app.click('[data-budget-settings-part="limits"]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-settings"] [data-settings-limits]') !== null`,
    'all limits',
  )
  await app.click('[data-budget-settings-back]')
  await app.waitFor(`return document.querySelector('[data-budget-settings-list]') !== null`, 'the list again')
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
