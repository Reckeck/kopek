// T114: the nodes of planned and in-transit money draw in the scheme editor with their own titles.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

test('«Ожидаемые деньги» and «Продлить или отменить» draw in the editor', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const graph = JSON.stringify({ version: 1,
      nodes: [
        { id: 't', kind: 'trigger.expected', params: { event: 'overdue' }, position: { x: 0, y: 0 } },
        { id: 'n', kind: 'action.update_expected', params: { mode: 'extend', days: '7' }, position: { x: 320, y: 0 } },
        { id: 'r', kind: 'data.reserved', params: {}, position: { x: 0, y: 200 } },
      ],
      edges: [
        { id: 'e1', from: 't', from_port: 'out', to: 'n', to_port: 'in' },
        { id: 'e2', from: 't', from_port: 'item', to: 'n', to_port: 'item' },
      ] })
    const saved = await call('save_workflow', { input: { id: null, workflow: { name: 'T114 nodes', description: '', active: false, graph,
      react_to_workflows: false, max_amount: null, max_amount_currency: null } } })
    return (saved.workflow ?? saved).id`)
  await app.at(`/automations/workflows/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelectorAll('.vue-flow__node').length === 3`, 'three nodes')
  const text = await app.page.eval<string>(
    `return [...document.querySelectorAll('.vue-flow__node')].map((node) => node.textContent).join('|')`,
  )
  expect(text).toContain('Ожидаемые деньги')
  expect(text).toContain('Продлить или отменить')
  expect(text).toContain('Отложено на переводы')
  await app.screenshot('t114-nodes-1280')
})
