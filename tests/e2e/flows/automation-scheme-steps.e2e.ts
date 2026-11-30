import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A scheme no goal form holds (owner's shape, 29.11): on the 21st, ask, then an expense of 99 from a bank card. */
const seed = `${CALL}
  const card = (await call('list_stores')).find((store) => !store.archived && store.kind === 'bank')
  await call('set_store_currency', { id: card.id, currency: 'RUB' })
  const node = (id, kind, params) => ({ id, kind, params, position: { x: 0, y: 0 }, disabled: false, label: '' })
  const saved = await call('save_workflow', { input: { id: null, workflow: {
    name: 'Схема Q130', description: '', active: true, react_to_workflows: false, max_amount: null, max_amount_currency: null,
    graph: JSON.stringify({ version: 1, comments: [], nodes: [
      node('when', 'trigger.schedule', { every: 'month', interval: '1', day: 21, time: '09:00' }),
      node('ask', 'action.confirm', { timeout_hours: 72 }),
      node('then', 'action.transaction', { tx_kind: 'payment', account: { store: card.id }, amount: '99', category: null }),
    ], edges: [
      { id: 'when-ask', from: 'when', from_port: 'out', to: 'ask', to_port: 'in' },
      { id: 'ask-then', from: 'ask', from_port: 'true', to: 'then', to_port: 'in' },
    ] }),
  } } })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return [saved.workflow?.id ?? saved.id, card.name]`

// Q130 (owner, 30.11): a scheme without a goal form says «Что будет происходить», then «Открыть в схеме ›».
test('a scheme without a goal form shows its steps and opens on the canvas (Q130)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [id, account] = await app.page.eval<[string, string]>(seed)
  await app.at('/automations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-mine-id="${id}"] a') !== null`, 'the scheme listed')
  await app.click(`[data-mine-id="${id}"] a`)
  await app.waitFor(
    `return document.querySelector('[data-goal-scheme-only] [data-scheme-steps] li') !== null`,
    'the steps',
  )

  const rows = await app.page.eval<{ kind: string; title: string; line: string; value: string; links: string[] }[]>(
    `return [...document.querySelectorAll('[data-scheme-step]')].map((row) => ({
      kind: row.dataset.schemeStep,
      title: row.querySelector('[data-list-row-title]').textContent.trim(),
      line: row.querySelector('[data-list-row-subtitle]')?.textContent.trim() ?? '',
      value: row.querySelector('[data-list-row-value]')?.textContent.replace(/\\s+/g, ' ').trim() ?? '',
      links: [...row.querySelectorAll('[data-list-row-subtitle] a')].map((link) => link.textContent.trim()),
    }))`,
  )
  expect(rows.map((row) => [row.kind, row.title])).toEqual([
    ['when', 'Когда'],
    ['then', 'Тогда'],
    ['then', 'Тогда'],
  ])
  expect(rows[1].line).toBe('спросить вас перед записью')
  expect(rows[2].line).toBe(`расход с ${account}`)
  expect(rows[2].links).toEqual([account])
  // Q130: a sum without an asset reads in its account's currency (RUB, the base is USD), in the block and in the row.
  expect(rows[2].value).toMatch(/^99 ?₽$/)
  const row = await app.page.eval<string>(
    `return document.querySelector('[data-mine-id="${id}"] [data-money-currency], [data-mine-id="${id}"]').closest('li').textContent.replace(/\\s+/g, '')`,
  )
  expect(row).toMatch(/−99₽/)
  expect(await app.exists('[data-goal-scheme-only] [data-goal-open-scheme]')).toBe(true)

  await app.click('[data-goal-open-scheme]')
  await app.waitFor(`return location.pathname === '/automations/workflows/${id}'`, 'the canvas of the scheme')
})
