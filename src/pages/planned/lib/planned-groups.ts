/**
 * «Запланировано и в пути» (boards «Planned and in transit» desktop and phone; spec redesign-b v3.4, ADR 06): the items
 * split into «В пути», «Запланировано» and «Недавно завершены», a filter by direction, and the two totals.
 */
export type PlannedFilter = 'all' | 'out' | 'in' | 'transit'
export const PLANNED_FILTERS: readonly PlannedFilter[] = ['all', 'out', 'in', 'transit']

export const isOpen = (view: ExpectedView) => view.state === 'planned' || view.state === 'in_transit'

/**
 * «Уйдёт»: a planned transfer from an own account, money still to send. Once sent it is «В пути» and awaited where it
 * goes, as every income and refund is («Ждём», board: «250 000 ₽ своих в пути»).
 */
export const isOutgoing = (view: ExpectedView) => view.kind === 'transfer' && view.own_money && view.state === 'planned'

export function filtered(views: readonly ExpectedView[], filter: PlannedFilter): ExpectedView[] {
  if (filter === 'out') return views.filter(isOutgoing)
  if (filter === 'in') return views.filter((view) => !isOutgoing(view))
  if (filter === 'transit') return views.filter((view) => view.state === 'in_transit')
  return [...views]
}

/** How many «Последние завершённые» the page shows. */
export const RECENT_DONE = 5

export function groups(views: readonly ExpectedView[]) {
  return {
    transit: views.filter((view) => view.state === 'in_transit'),
    planned: views.filter((view) => view.state === 'planned'),
    done: views.filter((view) => !isOpen(view)).slice(0, RECENT_DONE),
  }
}

/** «Ждём» and «Уйдёт» of the open items, each in the currency of its first item; `null` when there is none. */
export function totals(views: readonly ExpectedView[]) {
  const open = views.filter(isOpen)
  const sum = (items: ExpectedView[]) =>
    items.length
      ? { amount: items.reduce((total, view) => total + Number(view.amount), 0), currency: items[0].asset.symbol }
      : null
  const coming = open.filter((view) => !isOutgoing(view))
  const leaving = open.filter(isOutgoing)
  return {
    coming: sum(coming),
    ownOnTheWay: sum(coming.filter((view) => view.own_money)),
    leaving: sum(leaving),
    reserved: sum(leaving.filter((view) => view.reserve)),
  }
}
