import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const rowNames = (scope: string) =>
  `return [...document.querySelectorAll('${scope} [data-mine-row]')].map((row) => row.querySelector('a span span')?.textContent.trim())`

// Q113 (owner, 29.11): a rule made with «Новое правило» (a schedule, then «Записать расход» from the account) and a
// scheme that distributes money to the account both belong to it: the filtered automations page and the account's
// card list them. «Новое правило» under the «Счёт: …» chip starts on that account.
test('a scheme that moves money of an account is listed under it, and a new rule starts on it (Q113)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const accountId = await app.page.eval<string>(`${CALL}
    const base = { kind: 'bank', color: '#16a34a', note: '', purpose: 'everyday', parent_id: null }
    const card = await call('create_store', { input: { ...base, name: 'Карта Q113' } })
    const other = await call('create_store', { input: { ...base, name: 'Другой Q113' } })
    const node = (id, kind, params) => ({ id, kind, params, position: { x: 0, y: 0 }, disabled: false, label: '' })
    const wire = (from, to) => ({ id: from + '-' + to, from, from_port: 'out', to, to_port: 'in' })
    const save = (name, nodes, edges) => call('save_workflow', { input: { id: null, workflow: {
      name, description: '', active: false, react_to_workflows: false, max_amount: null, max_amount_currency: null,
      graph: JSON.stringify({ version: 1, nodes, edges, comments: [] }),
    } } })
    await save('Расход Q113', [
      node('when', 'trigger.schedule', { every: 'month', interval: '1', day: 21, time: '09:00' }),
      node('then', 'action.transaction', { tx_kind: 'payment', account: { store: card.id }, amount: '500', category: null }),
    ], [wire('when', 'then')])
    await save('Раздача Q113', [
      node('when', 'trigger.manual', {}),
      node('then', 'action.distribute', { from: { store: other.id }, targets: [{ account: { store: card.id }, share: '100' }] }),
    ], [wire('when', 'then')])
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return card.id`)

  await app.at(`/automations?account=${accountId}`, { width: 1280 })
  await app.waitFor(`return document.querySelectorAll('[data-mine-page] [data-mine-row]').length === 2`, 'two rows')
  expect((await app.page.eval<string[]>(rowNames('[data-mine-page]'))).sort()).toEqual(['Раздача Q113', 'Расход Q113'])

  // Q116: «+ Автоматизация» → a goal; its form starts on the account of the «Счёт» chip.
  await app.click('[data-mine-create]')
  await app.waitFor(`return document.querySelector('[data-goal-picker]') !== null`, 'the goal picker')
  await app.click('[data-goal-card="regular"]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor="goal"] [data-goal-store]')?.textContent.includes('Карта Q113')`,
    'the new automation on the account',
  )

  await app.at(`/stores/${accountId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('[data-account-automations] [data-mine-row]').length === 2`,
    'the account card rows',
  )
  expect((await app.page.eval<string[]>(rowNames('[data-account-automations]'))).sort()).toEqual([
    'Раздача Q113',
    'Расход Q113',
  ])
})
