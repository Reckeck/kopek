import { describe, expect, it } from 'vitest'

import { blankRule, graphOfRule, isRuleGraph, ruleOfGraph, type RuleDraft } from './rule-graph'

const salary: RuleDraft = { ...blankRule(), store: 'card', category: 'salary', amount: '20000', target: 'cushion' }

describe('rule graph', () => {
  it('saves «доход → перевести» with the «да» between them', () => {
    const graph = graphOfRule(salary)
    expect(graph.nodes.map((node) => node.kind)).toEqual([
      'trigger.transaction',
      'action.confirm',
      'action.transaction',
    ])
    expect(graph.nodes[0]?.params).toMatchObject({ tx_kind: 'topup', store: { store: 'card' }, category: 'salary' })
    expect(graph.nodes[2]?.params).toMatchObject({
      tx_kind: 'transfer',
      account: { store: 'card' },
      to: { store: 'cushion' },
      amount: '20000',
    })
    expect(graph.edges.map((edge) => `${edge.from}.${edge.from_port}>${edge.to}`)).toEqual([
      'when.out>ask',
      'ask.true>then',
    ])
  })

  it('writes the currency beside the bare amount of an operation (Q114)', () => {
    const internet: RuleDraft = {
      ...blankRule(),
      event: 'schedule',
      day: '21',
      store: 'card',
      action: 'payment',
      amount: '99',
      spend: 'internet',
    }
    expect(graphOfRule(internet, 'RUB').nodes.at(-1)?.params).toMatchObject({
      asset: 'RUB',
      amount: '99',
      category: 'internet',
    })
    expect(graphOfRule(internet).nodes.at(-1)?.params).not.toHaveProperty('asset')
    expect(ruleOfGraph(graphOfRule(internet, 'RUB'))).toMatchObject({ amount: '99', spend: 'internet', day: '21' })
  })

  it('reads back every rule it writes', () => {
    const rules: RuleDraft[] = [
      salary,
      { ...salary, asks: false },
      { ...blankRule(), event: 'payment', action: 'notify', text: 'Крупная трата', asks: false },
      {
        ...blankRule(),
        event: 'schedule',
        day: '10',
        store: 'card',
        action: 'payment',
        amount: '500',
        spend: 'internet',
      },
      { ...blankRule(), event: 'balance', store: 'card', threshold: '5000', action: 'remind', text: 'Пополнить' },
    ]
    for (const rule of rules) {
      const read = ruleOfGraph(graphOfRule(rule))
      expect(read).toMatchObject({ event: rule.event, action: rule.action, asks: rule.asks, store: rule.store })
    }
  })

  it('sends a transfer to a person or a company and reads it back (Q87)', () => {
    const toOleg: RuleDraft = { ...salary, target: '', targetContact: 'oleg' }
    const graph = graphOfRule(toOleg)
    expect(graph.nodes[2]?.params.to).toEqual({ contact: { contact_id: 'oleg', account_id: null } })
    expect(ruleOfGraph(graph)).toMatchObject({ target: '', targetContact: 'oleg' })
    expect(ruleOfGraph(graphOfRule(salary))).toMatchObject({ target: 'cushion', targetContact: '' })
  })

  it('leaves a bigger scheme to the graph editor', () => {
    const graph = graphOfRule(salary)
    expect(
      ruleOfGraph({
        ...graph,
        edges: [...graph.edges, { id: 'x', from: 'when', from_port: 'amount', to: 'then', to_port: 'amount' }],
      }),
    ).toBeNull()
    expect(ruleOfGraph({ ...graph, nodes: graph.nodes.slice(0, 1) })).toBeNull()
    const other = graphOfRule({ ...salary, asks: false })
    expect(
      ruleOfGraph({
        ...other,
        nodes: other.nodes.map((node) =>
          node.id === 'then' ? { ...node, params: { ...node.params, account: { store: 'x' } } } : node,
        ),
      }),
    ).toBeNull()
  })
})

describe('isRuleGraph', () => {
  it('tells a builder rule from a hand-built scheme or a broken graph', () => {
    expect(isRuleGraph(JSON.stringify(graphOfRule(salary)))).toBe(true)
    expect(isRuleGraph(JSON.stringify({ nodes: [], edges: [] }))).toBe(false)
    expect(isRuleGraph('{')).toBe(false)
  })
})
