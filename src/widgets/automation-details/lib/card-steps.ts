/**
 * «Что будет происходить» of a rule's card (boards 478859, 1032993): «Когда», «Спросить» and one «Сделать» per
 * action, each a row with its line under the name and the sum at the end.
 */
import type { Names } from './card-view'

type Translate = (key: string, params?: Record<string, unknown>) => string

export type StepKind = 'when' | 'ask' | 'do'

export interface CardStep {
  kind: StepKind
  /** What the row's icon shows: the trigger's or the action's kind. */
  icon: string
  title: string
  line: string
  amount: string | null
  currency: string | null
}

const ACTION_LINES = ['transfer', 'topup', 'payment', 'convert', 'distribute', 'notify', 'reminder'] as const

function whenLine(card: AutomationCard, names: Names, t: Translate, when: string): string {
  const trigger = card.trigger
  if (trigger.kind !== 'transaction') return when
  const store = trigger.store ? names.store(trigger.store) : ''
  const category = trigger.category ? names.category(trigger.category) : ''
  const kind = trigger.tx_kind === 'payment' ? 'payment' : 'topup'
  return t(`automationCard.step.when.${kind}${store ? 'Store' : ''}${category ? 'Category' : ''}`, { store, category })
}

/** `contact`: the name of the template's contact (Q76), said after an income («от …») or a payment («→ …»). */
export function cardSteps(card: AutomationCard, names: Names, t: Translate, when: string, contact = ''): CardStep[] {
  const trigger = card.trigger
  const steps: CardStep[] = [
    {
      kind: 'when',
      icon: trigger.kind === 'transaction' ? trigger.tx_kind : trigger.kind,
      title: t('automationCard.step.whenTitle'),
      line: whenLine(card, names, t, when),
      amount: null,
      currency: null,
    },
  ]
  if (card.asks)
    steps.push({
      kind: 'ask',
      icon: 'ask',
      title: t('automationCard.step.askTitle'),
      line: t('automationCard.step.askLine'),
      amount: null,
      currency: null,
    })
  for (const action of card.actions) {
    const { money } = action
    const verb = (ACTION_LINES as readonly string[]).includes(action.kind) ? action.kind : 'other'
    const line = t(`automationCard.step.do.${verb}`, {
      from: money.from_store ? names.store(money.from_store) : '',
      to: money.to_store ? names.store(money.to_store) : '',
      title: action.title,
      percent: action.percent ?? '',
    })
      .replace(/\s+/g, ' ')
      .replace(/\s*→\s*$/, '')
      .trim()
    const named = contact && (action.kind === 'topup' || action.kind === 'payment')
    steps.push({
      kind: 'do',
      icon: action.kind,
      title: t('automationCard.step.doTitle'),
      line: named ? `${line} ${t(`automationCard.step.contact.${action.kind}`, { name: contact })}` : line,
      amount: action.percent ? null : money.amount,
      currency: money.currency,
    })
  }
  return steps
}
