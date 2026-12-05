import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route.name`

// «Goal» (boards 529264, 995356): a row of the Budget's «Цели» sheet opens the goal's screen; an old card address
// (the plan's, now a redirect to the Budget page, Q36) lands there too.
test('a goal row opens the goal screen with its chart, forecast and history', async ({ app }) => {
  await app.unlock()
  await app.at('/money?sheet=goals')
  await app.waitFor(`return document.querySelector('[data-goal-row]') !== null`, 'a goal row')
  await app.click('[data-goal-row]')
  await app.waitFor(`${ROUTE} === 'money-goal'`, 'the goal screen')
  await app.waitFor(`return document.querySelector('[data-goal-chart] svg') !== null`, 'the projection chart')
  expect(await app.exists('[data-goal-forecast]')).toBe(true)
  expect(await app.exists('[data-goal-actions] [data-goal-top-up]')).toBe(true)
  await app.waitFor(
    `return document.querySelector('[data-goal-history] [data-tx-open]') !== null`,
    'the top-ups in «История»',
  )

  await app.click('[data-goal-edit]')
  await app.waitFor(`return document.querySelector('[data-overlay="goal"]') !== null`, 'the goal editor')
})

test('a goal card address on the Budget page opens the goal screen', async ({ app }) => {
  await app.unlock()
  await app.at('/money')
  await app.page.eval(`
    const { call } = await import('/src/shared/api/ipc.ts')
    const id = (await call('list_goals'))[0].id
    await document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/money?open=goal:' + id)
    return true`)
  await app.waitFor(`${ROUTE} === 'money-goal'`, 'the goal screen')
})
