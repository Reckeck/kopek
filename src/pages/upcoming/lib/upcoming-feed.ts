/**
 * «Скоро» (soon-notices A): one feed by day of what comes and what leaves — the planned items of `get_upcoming`
 * (payments, utilities, loans, debts, reminders, runs) interleaved with the planned one-off expected money, the money in
 * transit above it and the recently done ones under it.
 */

/** How many days ahead the feed reads. */
export const UPCOMING_SPAN_DAYS = 30

/** How many done expected items «Прошло» keeps. */
export const RECENT_DONE = 5

export const isOpen = (view: ExpectedView) => view.state === 'planned' || view.state === 'in_transit'

/**
 * Money that leaves: a planned transfer from an own account, still to send. Once sent it is «В пути» and awaited where
 * it goes, as every income and refund is.
 */
export const isOutgoing = (view: ExpectedView) => view.kind === 'transfer' && view.own_money && view.state === 'planned'

/** One row of a day: a planned item or a planned expected one. */
export type FeedEntry = { kind: 'item'; item: UpcomingItem } | { kind: 'expected'; view: ExpectedView }

export interface FeedDay {
  date: string
  entries: FeedEntry[]
}

/** The day an expected item stands on: its first day, or today once that has passed (an overdue one waits on today). */
export const expectedDay = (view: ExpectedView, today: string) => (view.earliest < today ? today : view.earliest)

/**
 * The planned items without the reminders another block of the page already shows: a home's «Оплатить ЖКХ» and rent
 * reminders while its bill card is shown under the feed (`covered`), so nothing is listed twice.
 */
export function withoutCovered(
  items: readonly UpcomingItem[],
  reminders: readonly Reminder[],
  covered: readonly ReminderSource[],
): UpcomingItem[] {
  const hidden = new Set(
    reminders
      .filter((reminder) =>
        covered.some((source) => source.kind === reminder.source?.kind && source.id === reminder.source.id),
      )
      .map((reminder) => reminder.id),
  )
  return items.filter((item) => item.kind !== 'reminder' || !hidden.has(item.source_id))
}

/** The feed by day, oldest first; inside a day the planned items first, then the expected ones. */
export function feedDays(items: readonly UpcomingItem[], expected: readonly ExpectedView[], today: string): FeedDay[] {
  const days = new Map<string, FeedEntry[]>()
  const add = (date: string, entry: FeedEntry) => days.set(date, [...(days.get(date) ?? []), entry])
  for (const item of items) add(item.date, { kind: 'item', item })
  for (const view of expected.filter((each) => each.state === 'planned'))
    add(expectedDay(view, today), { kind: 'expected', view })
  return [...days.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, entries]) => ({ date, entries }))
}

/** The money in transit, the soonest first. */
export const inTransit = (expected: readonly ExpectedView[]) =>
  expected.filter((view) => view.state === 'in_transit').sort((left, right) => left.latest.localeCompare(right.latest))

/** «Прошло»: the last done expected items, as `list_expected` orders them. */
export const recentDone = (expected: readonly ExpectedView[]) =>
  expected.filter((view) => !isOpen(view)).slice(0, RECENT_DONE)

/** A signed amount with its currency: money in is positive. */
export interface Flow {
  amount: number
  currency: string
}

/** The signed flows of the shown span: every item with an amount and every open expected one. */
export function flowsOf(items: readonly UpcomingItem[], expected: readonly ExpectedView[]): Flow[] {
  const planned = items.flatMap((item) =>
    item.amount !== null && item.asset ? [{ amount: Number(item.amount), currency: item.asset.symbol }] : [],
  )
  const open = expected
    .filter(isOpen)
    .map((view) => ({ amount: (isOutgoing(view) ? -1 : 1) * Number(view.amount), currency: view.asset.symbol }))
  return [...planned, ...open]
}

/**
 * «Придёт» and «Уйдёт» in one currency: each flow converted by `convert` (null when there is no rate yet, then it is
 * left out); `leaving` is positive.
 */
export function totalsOf(flows: readonly Flow[], convert: (flow: Flow) => number | null) {
  let coming = 0
  let leaving = 0
  for (const flow of flows) {
    const value = convert(flow)
    if (value === null || !Number.isFinite(value)) continue
    if (value > 0) coming += value
    else leaving -= value
  }
  return { coming, leaving }
}
