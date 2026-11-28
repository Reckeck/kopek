/**
 * «Заплати себе первым» as core builds it (`crates/workflow/src/templates.rs`): an income asks «да», then a share goes
 * to the emergency fund up to its target and the rest to the chosen account. The card and the e2e read this shape.
 */

const node = (id: string, kind: string, column: number, row: number, params: Record<string, unknown>) => ({
  id,
  kind,
  params,
  position: { x: column * 300, y: row * 170 },
  disabled: false,
  label: '',
})

const WIRES: [string, string, string, string][] = [
  ['income', 'amount', 'share', 'a'],
  ['share', 'result', 'gap', 'amount'],
  ['share', 'result', 'text', 'a'],
  ['gap', 'to_cushion', 'text', 'b'],
  ['gap', 'rest', 'text', 'c'],
  ['income', 'out', 'ask', 'in'],
  ['text', 'text', 'ask', 'question'],
  ['gap', 'to_cushion', 'has_gap', 'a'],
  ['ask', 'true', 'to_fund', 'in'],
  ['has_gap', 'result', 'to_fund', 'condition'],
  ['to_fund', 'true', 'fund', 'in'],
  ['income', 'account', 'fund', 'account'],
  ['gap', 'store', 'fund', 'to'],
  ['gap', 'to_cushion', 'fund', 'amount'],
  ['gap', 'rest', 'has_rest', 'a'],
  ['fund', 'out', 'to_rest', 'in'],
  ['to_fund', 'false', 'to_rest', 'in'],
  ['has_rest', 'result', 'to_rest', 'condition'],
  ['to_rest', 'true', 'save', 'in'],
  ['income', 'account', 'save', 'account'],
  ['gap', 'rest', 'save', 'amount'],
]

export function payYourselfFirstGraph(params: Record<string, string>): WorkflowGraph {
  const value = (key: string) => params[key]?.trim() ?? ''
  return {
    version: 1,
    nodes: [
      node('income', 'trigger.transaction', 0, 0, {
        tx_kind: 'topup',
        category: value('category'),
        store: value('source'),
      }),
      node('share', 'logic.math', 0, 2, { op: 'percent', b: value('pct'), round: '2' }),
      node('gap', 'data.emergency_gap', 1, 2, {}),
      node('text', 'logic.text', 1, 3, {
        template: 'Пришёл доход. Отложить {a}: в подушку {b}, на счёт накоплений {c}?',
      }),
      node('ask', 'action.confirm', 1, 0, { timeout_hours: 72 }),
      node('has_gap', 'logic.compare', 2, 2, { op: 'gt', b: '0' }),
      node('to_fund', 'logic.branch', 2, 0, {}),
      node('fund', 'action.transaction', 3, 0, { tx_kind: 'transfer' }),
      node('has_rest', 'logic.compare', 3, 2, { op: 'gt', b: '0' }),
      node('to_rest', 'logic.branch', 4, 0, {}),
      node('save', 'action.transaction', 5, 0, { tx_kind: 'transfer', to: value('target') }),
    ],
    edges: WIRES.map(([from, fromPort, to, toPort]) => ({
      id: `${from}.${fromPort}-${to}.${toPort}`,
      from,
      from_port: fromPort,
      to,
      to_port: toPort,
    })),
    comments: [],
  }
}
