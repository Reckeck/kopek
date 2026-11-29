/** How the automation's card reads (Auto-1 · 3): `When`, `If`, `Do`, `Next time`, the runs. */

import { formatDayMonthShort, formatPct, formatWeekday } from '@/shared/lib/format'
import { composeSums, type SumPart } from '@/shared/lib/money-parts'
import { ruleWhenText } from '@/shared/lib/planning'

type Translate = (key: string, params?: Record<string, unknown>) => string
export type Names = {
  store: (id: string) => string
  category: (key: string) => string
  contact?: (id: string) => string
}

/** Where the money goes: a wallet, else the saved contact it leaves to (Q91). */
export function toPlace(money: CardMoney, names: Names): string {
  if (money.to_store) return names.store(money.to_store)
  return money.to_contact ? (names.contact?.(money.to_contact) ?? '') : ''
}

/** Where the money comes from: a wallet, else the saved contact it comes from. */
export function fromPlace(money: CardMoney, names: Names): string {
  if (money.from_store) return names.store(money.from_store)
  return money.from_contact ? (names.contact?.(money.from_contact) ?? '') : ''
}

/** «1 575 $», «157,50 $»: whole sums without kopecks, as on the frame. */
export function cardSum(amount: string, currency: string, at?: string): Exclude<SumPart, { text: string }> {
  const whole = Number.isInteger(Number(amount))
  return { amount, currency, decimals: whole ? 0 : 2, at }
}

/** `the 25th; on a day off — the Friday before`; `on an event` without a schedule. */
export function cardWhen(card: AutomationCard, t: Translate): string {
  const { schedule } = card
  if (!schedule) return t(card.trigger.kind === 'manual' ? 'automationCard.when.manual' : 'automationCard.when.event')
  return ruleWhenText(schedule, card.workday, t)
}

/** ``Salary` arrived at Tinkoff`, `on schedule`. */
export function cardIf(trigger: CardTrigger, names: Names, t: Translate): string {
  if (trigger.kind === 'schedule') return t('automationCard.if.schedule')
  if (trigger.kind === 'manual') return t('automationCard.if.manual')
  if (trigger.kind === 'other') return t('automationCard.if.other')
  const store = trigger.store ? names.store(trigger.store) : ''
  const kind = trigger.tx_kind === 'payment' ? 'payment' : 'topup'
  const key = `automationCard.if.${kind}${trigger.category ? 'Category' : ''}${store ? 'Store' : ''}`
  return t(key, { category: trigger.category ? names.category(trigger.category) : '', store })
}

const VERBS = ['transfer', 'topup', 'payment', 'convert', 'distribute', 'notify', 'reminder'] as const

/** One action: `transfer 10 % to Cash`, `record 1,575 $ at Tinkoff`, `Remind…`. */
function actionText(action: CardAction, names: Names, t: Translate): SumPart[] {
  const { money } = action
  const { mark, parts } = composeSums()
  const from = fromPlace(money, names)
  const to = toPlace(money, names)
  const sum = action.percent
    ? formatPct(action.percent, { decimals: Number.isInteger(Number(action.percent)) ? 0 : 1 })
    : money.amount && money.currency
      ? mark(cardSum(money.amount, money.currency))
      : ''
  const known = (VERBS as readonly string[]).includes(action.kind) ? action.kind : 'other'
  // Money handed to a person or a company reads with the arrow of the rule's phrase: «перевести 30 000 ₽ → Аня».
  const verb = known === 'transfer' && !money.to_store && money.to_contact ? 'transferContact' : known
  const text = t(`automationCard.do.${verb}`, { sum, from, to, title: action.title })
    .replace(/\s+/g, ' ')
    .replace(/\s+([,;])/g, '$1')
    .trim()
  return parts(text)
}

/** Every action of the card, «; » between them. */
export function cardDo(card: AutomationCard, names: Names, t: Translate): SumPart[] {
  if (!card.actions.length) return [{ text: t('automationCard.do.nothing') }]
  return card.actions.flatMap((action, index): SumPart[] => [
    ...(index ? [{ text: '; ' }] : []),
    ...actionText(action, names, t),
  ])
}

/** `Nov 25 (Wed)`. */
export function cardNext(iso: string | null, t: Translate): string {
  if (!iso) return t('automationCard.next.none')
  return `${formatDayMonthShort(iso)} (${formatWeekday(new Date(iso), 'long')})`
}

/** How a run ended, and the tone it is said in. */
export type RunTone = 'pos' | 'wrn' | 'neg' | 'mut'
export function statusTone(status: JournalStatus): RunTone {
  if (status === 'done') return 'pos'
  if (status === 'asking' || status === 'waiting' || status === 'partial') return 'wrn'
  if (status === 'failed' || status === 'rejected') return 'neg'
  return 'mut'
}

/** The text colour of each tone: green done, amber needs you, red broke. */
export const RUN_TONE_CLASS: Record<RunTone, string> = {
  pos: 'text-success',
  wrn: 'text-warning',
  neg: 'text-destructive',
  mut: 'text-muted-foreground',
}

/** The colour class of a run's outcome word. */
export const runToneClass = (status: JournalStatus): string => RUN_TONE_CLASS[statusTone(status)]

/** `157.50 $ → Cash`, `1,575 $ from Tinkoff`, or the run's note. */
export function runMoney(entry: JournalEntry, names: Names): SumPart[] {
  const { money } = entry
  const sum = money.amount && money.currency ? cardSum(money.amount, money.currency, entry.at) : null
  // Money that leaves lands in a wallet or, for a payment, in a category.
  const to = toPlace(money, names) || (money.category ? names.category(money.category) : '')
  const from = fromPlace(money, names)
  if (sum && to) return [sum, { text: ` → ${to}` }]
  if (sum && from) return [sum, { text: ` · ${from}` }]
  return sum ? [sum] : entry.note ? [{ text: entry.note }] : []
}
