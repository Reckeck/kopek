import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const ROUTE = `document.querySelector('#app').__vue_app__.config.globalProperties.$router.currentRoute.value`

// Q128 (owner, 30.11): the account page shows the automations manager's own list, filtered by the account and grouped;
// a row opens the same goal editor as on «Автоматизации» (not the old card), «+ Автоматизация» starts on the account.
test('an account page lists only its automations by group, a row opens the goal editor (Q128)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [accountId, advanceId] = await app.page.eval<[string, string]>(`${CALL}
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const base = { kind: 'bank', color: '#16a34a', note: '', purpose: 'everyday' }
    const account = await call('create_store', { input: { ...base, name: 'Карта Q128', parent_id: null } })
    const sub = await call('create_store', { input: { ...base, name: 'Копилка Q128', parent_id: account.id } })
    const other = await call('create_store', { input: { ...base, name: 'Другой Q128', parent_id: null } })
    const ids = []
    for (const [store, name] of [[account, 'Зарплата Q128'], [sub, 'Аванс Q128'], [other, 'Чужая Q128']]) {
      const draft = { ...defaultPayout('salary', name, 'rub'), category: 'salary', storeId: store.id, amount: '1000' }
      ids.push((await call('create_automation', { input: salaryInput(draft) })).id)
    }
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return [account.id, ids[1]]`)

  await app.at(`/stores/${accountId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('[data-account-automations] [data-automation-group="money"] [data-mine-row]').length === 2`,
    'the two rows under money',
  )
  const names = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-account-automations] [data-mine-row]')].map((row) => row.querySelector('a span span')?.textContent.trim())`,
  )
  expect(names.sort()).toEqual(['Аванс Q128', 'Зарплата Q128'])

  await app.click(`[data-account-automations] [data-mine-id="${advanceId}"] a`)
  await app.waitFor(
    `return ${ROUTE}.query.edit === ${JSON.stringify(advanceId)} && document.querySelector('[data-automation-editor-panel] [data-automation-editor="edit"]') !== null`,
    'the goal editor in the panel',
  )
  expect(await app.exists('[data-automation-card]')).toBe(false)
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-automation-editor-head] h2').textContent.trim()`),
  ).toBe('Аванс Q128')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe(`/stores/${accountId}`)

  await app.click('[data-account-automations] [data-account-automations-create]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-goal-picker]') !== null`,
    'the goal picker in the panel',
  )
  await app.click('[data-goal-card="regular"]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor="goal"] [data-goal-store]')?.textContent.includes('Карта Q128')`,
    'the new automation on the account',
  )
})

test('on a phone an account row opens the goal editor in a sheet (Q128)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [accountId, id] = await app.page.eval<[string, string]>(`${CALL}
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const input = { kind: 'bank', color: '#16a34a', note: '', purpose: 'everyday', parent_id: null, name: 'Телефон Q128' }
    const account = await call('create_store', { input })
    const draft = { ...defaultPayout('salary', 'Доход Q128', 'rub'), category: 'salary', storeId: account.id, amount: '500' }
    const saved = await call('create_automation', { input: salaryInput(draft) })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return [account.id, saved.id]`)
  await app.at(`/stores/${accountId}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-mine-id="${id}"] a') !== null`, 'the row')
  await app.click(`[data-mine-id="${id}"] a`)
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-sheet] [data-automation-editor="edit"]') !== null`,
    'the editor sheet',
  )
  expect(await app.exists('[data-automation-card]')).toBe(false)
})
