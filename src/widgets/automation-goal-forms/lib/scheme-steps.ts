/**
 * «Что будет происходить» of a scheme no goal form can hold (Q130): «Когда» (what starts it), one «Если» per condition
 * on its way and one «Тогда» per thing it does, from the rule's card (`get_automation_card`) and its graph. Named
 * accounts, contacts and categories come out as links.
 */
import { accountCurrency } from '@/shared/lib/account-currency'
import { ruleWhenText } from '@/shared/lib/planning'

import { type Named, type Names, type StepPart, phrase } from './step-phrase'

export type { Names, StepPart } from './step-phrase'

type Translate = (key: string, params?: Record<string, unknown>) => string

export type SchemeStepKind = 'when' | 'if' | 'then'

export interface SchemeStep {
  kind: SchemeStepKind
  /** What the row's icon shows: the trigger's, the condition's or the action's kind. */
  icon: string
  title: string
  parts: StepPart[]
  amount: string | null
  /** `null` with an amount: the base currency. */
  currency: string | null
  /** A share of the incoming money, in percent (instead of an amount). */
  share: string | null
}

const KNOWN_ACTIONS = ['transfer', 'topup', 'payment', 'convert', 'distribute', 'notify', 'reminder'] as const
const COMPARE_SIGNS: Record<string, string> = { gt: '>', gte: '≥', lt: '<', lte: '≤', eq: '=', ne: '≠' }
const SUBJECTS: Record<string, string> = {
  'data.budget': 'budget',
  'trigger.balance': 'balance',
  'data.balance': 'balance',
}
const WORKDAY_PORTS = ['workday', 'weekend', 'holiday']

const store = (names: Names, id: string | null): Named | '' =>
  id ? { ref: { kind: 'store', id }, name: names.store(id) } : ''
const contact = (names: Names, id: string | null): Named | '' =>
  id ? { ref: { kind: 'contact', id }, name: names.contact(id) } : ''
const category = (names: Names, key: string | null): Named | '' =>
  key ? { ref: { kind: 'category', id: key }, name: names.category(key) } : ''

const step = (kind: SchemeStepKind, icon: string, title: string, parts: StepPart[]): SchemeStep => ({
  kind,
  icon,
  title,
  parts,
  amount: null,
  currency: null,
  share: null,
})

function storeParam(value: unknown): string | null {
  if (typeof value === 'string') return value || null
  return (value as { store?: string } | null)?.store ?? null
}

function whenParts(card: AutomationCard, graph: WorkflowGraph | null, names: Names, t: Translate): StepPart[] {
  const { trigger } = card
  if (trigger.kind === 'schedule')
    return [
      { text: card.schedule ? ruleWhenText(card.schedule, card.workday, t) : t('automationCard.step.when.schedule') },
    ]
  if (trigger.kind === 'manual') return [{ text: t('automationCard.when.manual') }]
  if (trigger.kind === 'transaction') {
    const kind = trigger.tx_kind === 'payment' || trigger.tx_kind === 'topup' ? trigger.tx_kind : 'any'
    const key = `automationCard.step.when.${kind}${trigger.store ? 'Store' : ''}${trigger.category ? 'Category' : ''}`
    const parts = phrase(key, { store: store(names, trigger.store), category: category(names, trigger.category) }, t)
    return card.schedule && card.follows
      ? [
          ...parts,
          { text: t('automationCard.step.when.follows', { when: ruleWhenText(card.schedule, card.workday, t) }) },
        ]
      : parts
  }
  const node = graph?.nodes.find((entry) => !entry.disabled && entry.kind === trigger.node_kind)
  if (trigger.node_kind === 'trigger.balance' && node) {
    const above = node.params.condition === 'above'
    const params = { store: store(names, storeParam(node.params.store)), value: String(node.params.value ?? '0') }
    return phrase(`automationCard.step.when.balance${above ? 'Above' : 'Below'}`, params, t)
  }
  return [{ text: t('automationCard.step.when.other') }]
}

function sourceOf(graph: WorkflowGraph, node: string, port: string) {
  const edge = graph.edges.find((entry) => entry.to === node && entry.to_port === port)
  const from = edge && graph.nodes.find((entry) => entry.id === edge.from)
  return from && edge ? { node: from, port: edge.from_port } : null
}

function conditionText(graph: WorkflowGraph, node: WorkflowNode, t: Translate): string {
  if (node.kind === 'logic.throttle')
    return t('automationCard.step.if.throttle', { hours: String(node.params.hours ?? '24') })
  const source = sourceOf(graph, node.id, 'condition')
  if (source?.node.kind === 'data.workday' && WORKDAY_PORTS.includes(source.port))
    return t(`automationCard.step.if.${source.port}`)
  if (source?.node.kind === 'logic.compare') {
    const compare = source.node
    const subject = SUBJECTS[sourceOf(graph, compare.id, 'a')?.node.kind ?? ''] ?? 'value'
    const sign = COMPARE_SIGNS[String(compare.params.op ?? '')]
    if (sign)
      return t('automationCard.step.if.compare', {
        subject: t(`automationCard.step.if.subject.${subject}`),
        sign,
        value: String(compare.params.b ?? '0'),
      })
  }
  return t('automationCard.step.if.condition')
}

function conditionSteps(graph: WorkflowGraph | null, t: Translate): SchemeStep[] {
  const gates = (graph?.nodes ?? []).filter(
    (node) => !node.disabled && ['logic.branch', 'logic.guard', 'logic.throttle'].includes(node.kind),
  )
  return gates.map((node) =>
    step('if', node.kind === 'logic.throttle' ? 'throttle' : 'if', t('automationCard.step.ifTitle'), [
      { text: graph ? conditionText(graph, node, t) : '' },
    ]),
  )
}

function actionStep(action: CardAction, names: Names, t: Translate): SchemeStep {
  const { money } = action
  const verb = (KNOWN_ACTIONS as readonly string[]).includes(action.kind) ? action.kind : 'other'
  const named = verb === 'payment' && money.category ? 'paymentCategory' : verb
  const params = {
    from: store(names, money.from_store) || contact(names, money.from_contact),
    to: store(names, money.to_store) || contact(names, money.to_contact),
    category: category(names, money.category),
    title: action.title,
  }
  const titled = (verb === 'notify' || verb === 'reminder') && !action.title ? `${verb}Bare` : named
  return {
    ...step(
      'then',
      action.kind,
      t('automationCard.step.thenTitle'),
      phrase(`automationCard.step.do.${titled}`, params, t),
    ),
    amount: action.percent ? null : money.amount,
    currency: action.percent
      ? null
      : (money.currency ?? accountCurrency((id) => names.storeCurrency?.(id), money.from_store, money.to_store)),
    share: action.percent,
  }
}

/** The rows of the block: «Когда», each «Если», «Тогда» (a question first when it asks), in that order. */
export function schemeSteps(
  card: AutomationCard,
  graph: WorkflowGraph | null,
  names: Names,
  t: Translate,
): SchemeStep[] {
  const trigger = card.trigger
  const icon =
    trigger.kind === 'transaction' ? trigger.tx_kind : trigger.kind === 'other' ? trigger.node_kind : trigger.kind
  const steps = [step('when', icon, t('automationCard.step.whenTitle'), whenParts(card, graph, names, t))]
  steps.push(...conditionSteps(graph, t))
  if (card.asks)
    steps.push(step('then', 'ask', t('automationCard.step.thenTitle'), [{ text: t('automationCard.step.ask') }]))
  steps.push(...card.actions.map((action) => actionStep(action, names, t)))
  if (!card.actions.length)
    steps.push(
      step('then', 'other', t('automationCard.step.thenTitle'), [{ text: t('automationCard.step.do.nothing') }]),
    )
  return steps
}

/** The graph a workflow keeps as text; a broken one reads as none (the block then shows no conditions). */
export function parseSchemeGraph(raw: string | null | undefined): WorkflowGraph | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as WorkflowGraph
  } catch {
    return null
  }
}
