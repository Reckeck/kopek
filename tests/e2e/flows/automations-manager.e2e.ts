import { type App, expect, test } from '../harness/app'

/** A real mouse click in the middle of `selector` (a menu trigger opens on the pointer, not on `click()`). */
async function press(app: App, selector: string) {
  await app.waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
    return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    })
}

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const ROUTE = `document.querySelector('#app').__vue_app__.config.globalProperties.$router.currentRoute.value`

/** A salary repeat «Зарплата Q116», listed under «Деньги по расписанию». */
const seed = `${CALL}
  const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
  const [store] = await call('list_stores')
  const draft = { ...defaultPayout('salary', 'Зарплата Q116', 'rub'), category: 'salary', storeId: store.id, amount: '1000' }
  const saved = await call('create_automation', { input: salaryInput(draft) })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return saved.id`

// Q116 step A (owner, 29.11): one entry «+ Автоматизация» to a goal picker, the list by groups, a row opens its editor.
test('«Автоматизации»: groups, the goal picker, a row opens its editor, no banner or templates (Q116)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(seed)
  await app.at('/automations', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-automation-group="money"] [data-mine-id="${id}"]') !== null`,
    'the salary under money',
  )
  expect(await app.exists('[data-mine-waiting]')).toBe(false)
  expect(await app.exists('[data-mine-templates]')).toBe(false)
  const groups = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-automation-group]')].map((group) => group.dataset.automationGroup)`,
  )
  expect(groups[0]).toBe('money')
  for (const group of await app.page.eval<number[]>(
    `return [...document.querySelectorAll('[data-automation-group]')].map((group) => group.querySelectorAll('li').length)`,
  ))
    expect(group).toBeGreaterThan(0)
  expect(await app.exists('[data-sidebar="sidebar"] a[href="/automations"]')).toBe(false)
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-sidebar="sidebar"] [data-active="true"]')?.getAttribute('href') ?? ''`,
    ),
  ).toBe('/money')

  await app.click('[data-mine-create]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-goal-picker]') !== null`,
    'the picker in the panel',
  )
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-goal-card]').length`)).toBe(4)
  expect(await app.exists('[data-goal-scheme]')).toBe(true)
  await app.click('[data-goal-card="regular"]')
  await app.waitFor(
    `return ${ROUTE}.query.new === 'regular' && document.querySelector('[data-automation-editor="goal"]') !== null`,
    'the goal form',
  )

  await app.click(`[data-automation-group="money"] [data-mine-id="${id}"] a`)
  await app.waitFor(
    `return ${ROUTE}.query.edit === ${JSON.stringify(id)} && ${ROUTE}.query.kind === 'repeat' && document.querySelector('[data-automation-editor="edit"]') !== null`,
    'the editor of the row',
  )
  expect(await app.exists('[data-automation-card]')).toBe(false)
  // Opened once: one form in the panel, no dialog or sheet over it, the head names the automation.
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-automation-editor]').length`)).toBe(1)
  expect(await app.exists('[role="dialog"]')).toBe(false)
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-automation-editor-head] h2').textContent.trim()`),
  ).toBe('Зарплата Q116')

  // One «⋯», in the head: «Удалить» removes it (with undo) and closes the editor.
  expect(
    await app.page.eval<number>(
      `return document.querySelectorAll('[data-automation-editor] button[aria-haspopup="menu"]').length`,
    ),
  ).toBe(1)
  await press(app, '[data-automation-editor-head] button[aria-haspopup="menu"]')
  await app.waitFor(
    `return [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.textContent.trim() === 'Удалить')`,
    'the menu',
  )
  await app.clickText('[role="menuitem"]', '^Удалить$')
  await app.waitFor(`return document.querySelector('[data-automation-editor]') === null`, 'the editor closed')
  await app.waitFor(`return document.querySelector('[data-mine-id="${id}"]') === null`, 'the row gone')
})

test('on a phone «+ Автоматизация» opens the picker in a sheet (Q116)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-mine-create]') !== null`, 'the page')
  await app.click('[data-mine-create]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-sheet] [data-goal-picker]') !== null`,
    'the picker sheet',
  )
})

test('«Регулярные» has no «Платежи» view; the budget menu has no «Все автоматизации» and the new payment leads to «Автоматизации» (Q116, D1)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-regular-views]') !== null`, 'the page')
  expect(await app.exists('[data-regular-page]')).toBe(false)
  const tabs = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-tour="regular-views"] [role="tab"], [data-tour="regular-views"] button')].map((tab) => tab.textContent.trim())`,
  )
  expect(tabs).not.toContain('Платежи')
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="regular"]') !== null`, 'the budget button')
  await app.click('[data-bar="regular"]')
  await app.waitFor(`return document.querySelector('[data-regular-new]') !== null`, 'the regular menu')
  expect(await app.exists('[data-regular-all]')).toBe(false)
  await app.click('[data-regular-new]')
  await app.waitFor(
    `return location.pathname === '/automations' && location.search.includes('new=regular')`,
    'the new regular payment',
  )
})

/** The owner's shapes (29.11): a rule from the old «Новое правило» (schedule + confirm + expense 99) and an inactive scheme. */
const seedKinds = `${CALL}
  const card = (await call('list_stores')).find((store) => !store.archived && store.kind === 'bank')
  const node = (id, kind, params) => ({ id, kind, params, position: { x: 0, y: 0 }, disabled: false, label: '' })
  const wire = (from, to) => ({ id: from + '-' + to, from, from_port: 'out', to, to_port: 'in' })
  const save = (name, active, nodes, edges) => call('save_workflow', { input: { id: null, workflow: {
    name, description: '', active, react_to_workflows: false, max_amount: null, max_amount_currency: null,
    graph: JSON.stringify({ version: 1, nodes, edges, comments: [] }),
  } } })
  const rule = await save('По расписанию → Записать расход', true, [
    node('when', 'trigger.schedule', { every: 'month', interval: '1', day: 21, time: '09:00' }),
    node('ask', 'action.confirm', { timeout_hours: 72 }),
    node('then', 'action.transaction', { tx_kind: 'payment', account: { store: card.id }, amount: '99', category: null }),
  ], [wire('when', 'ask'), { id: 'ask-then', from: 'ask', from_port: 'true', to: 'then', to_port: 'in' }])
  const idle = await save('Схема Q116', false, [node('go', 'trigger.manual', {}), node('tell', 'action.notify', { title: 'x', text: 'x' })], [wire('go', 'tell')])
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return [rule.workflow?.id ?? rule.id, idle.workflow?.id ?? idle.id]`

// Q116 (owner, 29.11): every row is listed once and opens its editor — a rule, a scheme, a repeat, a reminder, an alert.
test('every automation is listed in a group and its row opens an editor without an error (Q116)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [rule, idle] = await app.page.eval<[string, string]>(seedKinds)
  await app.at('/automations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-mine-id="${rule}"]') !== null`, 'the rule listed')
  const all = await app.page.eval<number>(`${CALL} return (await call('list_my_automations')).length`)
  expect(
    await app.page.eval<number>(`return document.querySelectorAll('[data-automation-group] [data-mine-row]').length`),
  ).toBe(all)
  expect(await app.exists(`[data-automation-group="money"] [data-mine-id="${rule}"]`)).toBe(true)
  expect(await app.exists(`[data-mine-id="${idle}"]`)).toBe(true)

  const rows = await app.page.eval<[string, string][]>(
    `return [...document.querySelectorAll('[data-automation-group] [data-mine-row]')].map((row) => [row.dataset.mineId, row.dataset.mineRow])`,
  )
  for (const [id, kind] of rows) {
    await app.click(`[data-mine-id="${id}"] a`)
    await app.waitFor(
      `return location.pathname.startsWith('/automations/workflows/') || document.querySelector('[data-automation-editor="edit"] [data-testid="automation-goal-form"]') !== null`,
      `the editor of ${kind} ${id}`,
    )
    const failed = await app.page.eval<boolean>(
      `return document.querySelector('[data-automation-editor] [role="alert"]') !== null || document.body.textContent.includes('Не найдено')`,
    )
    expect({ id, kind, failed }).toEqual({ id, kind, failed: false })
    await app.at('/automations', { width: 1280 })
    await app.waitFor(`return document.querySelector('[data-mine-id="${id}"]') !== null`, 'the list again')
  }
})
