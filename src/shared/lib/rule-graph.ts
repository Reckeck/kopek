import { GRAPH_VERSION } from '@/shared/lib/workflow'

/**
 * A rule of the board's editor (485768, 484035): one event, one action, maybe a «да» between them.
 * It is stored as a small scheme: a trigger node, an optional `action.confirm`, an action node.
 */
export const RULE_EVENTS = ['payment', 'topup', 'schedule', 'balance'] as const
export type RuleEvent = (typeof RULE_EVENTS)[number]
export const RULE_ACTIONS = ['payment', 'transfer', 'remind', 'notify'] as const
export type RuleAction = (typeof RULE_ACTIONS)[number]

export interface RuleDraft {
  event: RuleEvent
  /** The wallet the rule watches and the action takes money from; empty: any (an operation event only). */
  store: string
  /** «Если»: the operation's category. */
  category: string
  /** «Если» of a schedule: the day of the month. */
  day: string
  /** «Если» of a balance: below (or above, Q116 «Следить») this. */
  threshold: string
  above: boolean
  action: RuleAction
  amount: string
  /** A transfer on an income: this percent of the income instead of `amount` (Q116 «Откладывать»); `''` — a sum. */
  share: string
  /** «Куда» of a transfer: a wallet… */
  target: string
  /** …or a person or a company (Q87, like quick add's Q77); one of the two is set. */
  targetContact: string
  /** «На что» of a recorded expense. */
  spend: string
  /** What a reminder or a notification says. */
  text: string
  asks: boolean
}

export const blankRule = (): RuleDraft => ({
  event: 'topup',
  store: '',
  category: '',
  day: '1',
  threshold: '',
  above: false,
  action: 'transfer',
  amount: '',
  share: '',
  target: '',
  targetContact: '',
  spend: '',
  text: '',
  asks: true,
})

type Params = Record<string, unknown>
const WHEN = 'when'
const ASK = 'ask'
const THEN = 'then'
const SHARE = 'share'

/** A percent of the income is only drawn for a transfer on an income. */
const sharesIncome = (rule: RuleDraft) =>
  rule.event === 'topup' && rule.action === 'transfer' && rule.share.trim() !== ''

function node(id: string, kind: string, column: number, params: Params): WorkflowNode {
  return { id, kind, params, position: { x: column * 300, y: 0 }, disabled: false, label: '' }
}

function wire(from: string, fromPort: string, to: string): WorkflowEdge {
  return { id: `${from}.${fromPort}-${to}.in`, from, from_port: fromPort, to, to_port: 'in' }
}

const storeRef = (id: string) => (id ? { store: id } : null)
/** «Куда»: the contact when one is picked, else the wallet (`AccountRef`). */
const targetRef = (rule: RuleDraft) =>
  rule.targetContact ? { contact: { contact_id: rule.targetContact, account_id: null } } : storeRef(rule.target)

function triggerOf(rule: RuleDraft): WorkflowNode {
  if (rule.event === 'schedule')
    return node(WHEN, 'trigger.schedule', 0, {
      every: 'month',
      interval: '1',
      day: Number(rule.day) || 1,
      time: '09:00',
    })
  if (rule.event === 'balance')
    return node(WHEN, 'trigger.balance', 0, {
      store: storeRef(rule.store),
      condition: rule.above ? 'above' : 'below',
      value: rule.threshold || '0',
    })
  return node(WHEN, 'trigger.transaction', 0, {
    tx_kind: rule.event,
    store: storeRef(rule.store),
    category: rule.category || null,
  })
}

function actionOf(rule: RuleDraft, column: number, currency: string): WorkflowNode {
  if (rule.action === 'remind') return node(THEN, 'action.reminder', column, { text: rule.text })
  if (rule.action === 'notify') return node(THEN, 'action.notify', column, { text: rule.text, title: '' })
  // The amount is a bare number: the operation's currency is written beside it (Q114).
  const base = {
    tx_kind: rule.action,
    account: storeRef(rule.store),
    amount: rule.amount || '0',
    ...(currency ? { asset: currency } : {}),
  }
  return rule.action === 'transfer'
    ? node(THEN, 'action.transaction', column, { ...base, to: targetRef(rule) })
    : node(THEN, 'action.transaction', column, { ...base, category: rule.spend || null })
}

/** The scheme a rule is saved as; `currency` is the money's (the wallet's own, else the base one). */
export function graphOfRule(rule: RuleDraft, currency = ''): WorkflowGraph {
  const when = triggerOf(rule)
  const then = actionOf(rule, rule.asks ? 2 : 1, currency)
  const nodes = rule.asks ? [when, node(ASK, 'action.confirm', 1, {}), then] : [when, then]
  const edges = rule.asks ? [wire(WHEN, 'out', ASK), wire(ASK, 'true', THEN)] : [wire(WHEN, 'out', THEN)]
  if (sharesIncome(rule)) {
    // «10% с зарплаты»: the income's amount through «B % от A» into the transfer's amount; it keeps the income's currency.
    nodes.push({
      ...node(SHARE, 'logic.math', 1, { op: 'percent', b: rule.share.trim(), round: '2' }),
      position: { x: 300, y: 200 },
    })
    edges.push(
      { id: `${WHEN}.amount-${SHARE}.a`, from: WHEN, from_port: 'amount', to: SHARE, to_port: 'a' },
      { id: `${SHARE}.result-${THEN}.amount`, from: SHARE, from_port: 'result', to: THEN, to_port: 'amount' },
    )
  }
  return { version: GRAPH_VERSION, nodes, edges, comments: [] }
}

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '')
const storeOf = (value: unknown) =>
  value && typeof value === 'object' && 'store' in value ? text((value as { store: unknown }).store) : ''
const contactOf = (value: unknown) => {
  const contact =
    value && typeof value === 'object' && 'contact' in value ? (value as { contact: unknown }).contact : null
  return contact && typeof contact === 'object' && 'contact_id' in contact
    ? text((contact as { contact_id: unknown }).contact_id)
    : ''
}

function eventOf(
  trigger: WorkflowNode,
): Pick<RuleDraft, 'event' | 'store' | 'category' | 'day' | 'threshold' | 'above'> | null {
  const params = trigger.params
  const base = { store: storeOf(params.store), category: '', day: '1', threshold: '', above: false }
  if (trigger.kind === 'trigger.schedule')
    return params.every === 'month' ? { ...base, event: 'schedule', day: text(params.day) || '1' } : null
  if (trigger.kind === 'trigger.balance')
    return params.condition === 'below' || params.condition === 'above'
      ? { ...base, event: 'balance', threshold: text(params.value), above: params.condition === 'above' }
      : null
  if (trigger.kind !== 'trigger.transaction' || (params.tx_kind !== 'payment' && params.tx_kind !== 'topup'))
    return null
  return { ...base, event: params.tx_kind, category: text(params.category) }
}

function doingOf(
  action: WorkflowNode,
): Pick<RuleDraft, 'action' | 'amount' | 'share' | 'target' | 'targetContact' | 'spend' | 'text'> | null {
  const params = action.params
  const base = { amount: '', share: '', target: '', targetContact: '', spend: '', text: text(params.text) }
  if (action.kind === 'action.reminder') return { ...base, action: 'remind' }
  if (action.kind === 'action.notify') return { ...base, action: 'notify' }
  if (action.kind !== 'action.transaction') return null
  const amount = text(params.amount)
  if (params.tx_kind === 'transfer')
    return { ...base, action: 'transfer', amount, target: storeOf(params.to), targetContact: contactOf(params.to) }
  return params.tx_kind === 'payment' ? { ...base, action: 'payment', amount, spend: text(params.category) } : null
}

/**
 * The rule a scheme is, when it is one: a trigger, maybe a «да», one action, wired in a line and
 * nothing else. A bigger scheme is `null`: it stays in the graph editor («Открыть схемой»).
 */
export function ruleOfGraph(graph: WorkflowGraph): RuleDraft | null {
  const shared = shareOf(graph)
  if (shared === null) return null
  const rule = lineRuleOf({
    ...graph,
    nodes: graph.nodes.filter((entry) => entry !== shared.node),
    edges: graph.edges.filter((edge) => !shared.edges.includes(edge)),
  })
  if (!rule || !shared.node) return rule
  return rule.event === 'topup' && rule.action === 'transfer' ? { ...rule, share: shared.percent, amount: '' } : null
}

/**
 * The «B % от A» between an income and its transfer (Q116 «Откладывать»): `node` is undefined when there is none,
 * `null` comes back when a math node is there but wired otherwise (a scheme).
 */
function shareOf(graph: WorkflowGraph): { node?: WorkflowNode; edges: WorkflowEdge[]; percent: string } | null {
  const math = graph.nodes.filter((entry) => !entry.disabled && entry.kind === 'logic.math')
  if (!math.length) return { edges: [], percent: '' }
  const share = math[0]
  if (math.length > 1 || share.params.op !== 'percent') return null
  const into = graph.edges.filter((edge) => edge.to === share.id)
  const out = graph.edges.filter((edge) => edge.from === share.id)
  const trigger = graph.nodes.find((entry) => entry.kind === 'trigger.transaction')
  const fromIncome =
    into.length === 1 && into[0].from === trigger?.id && into[0].from_port === 'amount' && into[0].to_port === 'a'
  const toAmount = out.length === 1 && out[0].from_port === 'result' && out[0].to_port === 'amount'
  return fromIncome && toAmount ? { node: share, edges: [...into, ...out], percent: text(share.params.b) } : null
}

function lineRuleOf(graph: WorkflowGraph): RuleDraft | null {
  const live = graph.nodes.filter((entry) => !entry.disabled)
  const trigger = live.find((entry) => entry.kind.startsWith('trigger.'))
  const ask = live.find((entry) => entry.kind === 'action.confirm')
  const action = live.find((entry) => entry !== trigger && entry !== ask)
  if (!trigger || !action || live.length !== (ask ? 3 : 2)) return null
  const event = eventOf(trigger)
  const doing = doingOf(action)
  if (!event || !doing) return null
  // A schedule watches no wallet: the rule's wallet is the one the money leaves.
  if (event.event === 'schedule') event.store = storeOf(action.params.account)
  // The action takes money from the watched wallet: a transfer from elsewhere is not this rule.
  if (action.kind === 'action.transaction' && storeOf(action.params.account) !== event.store) return null
  // A value wired into a field makes it a scheme, not a rule.
  if (graph.edges.some((edge) => edge.to_port !== 'in')) return null
  const linked = (from: string, port: string, to: string) =>
    graph.edges.some((edge) => edge.from === from && edge.from_port === port && edge.to === to)
  const wired = ask
    ? linked(trigger.id, 'out', ask.id) && linked(ask.id, 'true', action.id)
    : linked(trigger.id, 'out', action.id)
  return wired ? { ...event, ...doing, asks: Boolean(ask) } : null
}

/** Whether a saved workflow's graph is a rule the builder can hold; otherwise it is a hand-built node scheme. */
export function isRuleGraph(graph: string): boolean {
  try {
    return ruleOfGraph(JSON.parse(graph) as WorkflowGraph) !== null
  } catch {
    return false
  }
}
