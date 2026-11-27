/**
 * What the event screen (boards 850508, 851216, 850637) lists, read from `get_shared_event`: the bought items, who pays
 * whom and for what, everyone's share, and the plan against what was bought. Pure, so the sums are tested apart.
 */

/** The id of «я» in an event. */
export const ME = 'me'

/** How an item is shared: on everyone, on some of the people (`among` of them), or by units. */
export type SplitKind = 'all' | 'some' | 'units'

export interface PurchaseRow {
  id: string
  title: string
  category: string | null
  /** Who paid for it, `me` first. */
  buyers: string[]
  split: SplitKind
  among: number
  cost: number
}

export interface TransferRow {
  from: string
  to: string
  amount: number
  /** The items the money is for: bought by `to`, shared by `from`. */
  items: string[]
}

export interface ShareRow {
  id: string
  name: string
  me: boolean
  paid: number
  share: number
  /** What is still owed to them (positive) or by them (negative) inside the event. */
  balance: number
  /** Nothing bought and the share paid back: «оплачено». */
  paidOff: boolean
}

export interface PlanRow {
  id: string
  title: string
  unit: string
  qty: number | null
  bought: boolean
  buyers: string[]
  cost: number
  planned: number | null
}

const num = (value: string | null | undefined) => Number(value ?? 0)
/** Shares under a kopeck are rounding noise, as in the backend's tolerance. */
const settled = (value: number) => Math.abs(value) < 0.01

const meFirst = (ids: string[]) => [...ids.filter((id) => id === ME), ...ids.filter((id) => id !== ME)]

function splitOf(item: EventItem, people: number): { split: SplitKind; among: number } {
  if ('by_units' in item.split) return { split: 'units', among: Object.keys(item.split.by_units.units).length }
  const among = item.split.equal.among.length
  return among === 0 || among >= people ? { split: 'all', among: people } : { split: 'some', among }
}

const liveItems = (view: SharedEventView) => view.event.items.filter((item) => !item.cancelled)

/** «Покупки»: every item something was bought for, with its buyers, how it is shared and what it cost in the event's currency. */
export function purchaseRows(view: SharedEventView): PurchaseRow[] {
  const costs = new Map(view.items.map((row) => [row.item_id, num(row.cost)]))
  return liveItems(view)
    .filter((item) => item.purchases.length > 0)
    .map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category_id,
      buyers: meFirst([...new Set(item.purchases.map((purchase) => purchase.buyer || ME))]),
      ...splitOf(item, view.people.length),
      cost: costs.get(item.id) ?? 0,
    }))
}

/** The items `from` shares and `to` bought; when the money only passes through the organizer, what `from` shares at all. */
function itemsFor(view: SharedEventView, from: string, to: string): string[] {
  const shared = new Set(
    view.items
      .filter((row) => row.shares.some((share) => share.participant_id === from && num(share.amount) > 0))
      .map((row) => row.item_id),
  )
  const items = liveItems(view).filter((item) => shared.has(item.id))
  const bought = items.filter((item) => item.purchases.some((purchase) => (purchase.buyer || ME) === to))
  return (
    bought.length ? bought : items.filter((item) => item.purchases.some((purchase) => (purchase.buyer || ME) !== from))
  ).map((item) => item.title)
}

/** «Кто кому»: the backend's plan of payments, each with what it is for. */
export function transferRows(view: SharedEventView): TransferRow[] {
  return view.plan.map((payment) => ({
    from: payment.from,
    to: payment.to,
    amount: num(payment.amount),
    items: itemsFor(view, payment.from, payment.to),
  }))
}

/** How many payments it would take without netting: one from every sharer to every buyer of what they share. */
export function naiveTransfers(view: SharedEventView): number {
  const pairs = new Set<string>()
  const items = new Map(liveItems(view).map((item) => [item.id, item]))
  for (const row of view.items) {
    const buyers = items.get(row.item_id)?.purchases.map((purchase) => purchase.buyer || ME) ?? []
    for (const share of row.shares) {
      if (num(share.amount) <= 0) continue
      for (const buyer of buyers) if (buyer !== share.participant_id) pairs.add(`${share.participant_id}>${buyer}`)
    }
  }
  return pairs.size
}

/** «Доли»: what everyone bought, their share and what is left between them and the rest. */
export function shareRows(view: SharedEventView): ShareRow[] {
  return view.people.map((person) => {
    const paid = num(person.paid)
    const balance = -num(person.saldo)
    return {
      id: person.id,
      name: person.name,
      me: person.kind === 'me',
      paid,
      share: num(person.share),
      balance: settled(balance) ? 0 : balance,
      paidOff: paid === 0 && settled(balance) && num(person.moved) !== 0,
    }
  })
}

/** «План»: the items with a plan or a purchase, whether they are bought, by whom and for how much against the plan. */
export function planRows(view: SharedEventView): PlanRow[] {
  const rows = new Map(view.items.map((row) => [row.item_id, row]))
  return liveItems(view)
    .filter((item) => item.plan || item.purchases.length)
    .map((item) => {
      const row = rows.get(item.id)
      return {
        id: item.id,
        title: item.title,
        unit: item.unit,
        qty: row?.plan_qty ? num(row.plan_qty) : null,
        bought: row?.bought ?? item.purchases.length > 0,
        buyers: meFirst([...new Set(item.purchases.map((purchase) => purchase.buyer || ME))]),
        cost: num(row?.cost),
        planned: row?.plan_total ? num(row.plan_total) : null,
      }
    })
}

/** «Вне плана»: what was bought with no plan for it. */
export function offPlan(view: SharedEventView): { titles: string[]; amount: number } {
  const rows = planRows(view).filter((row) => row.planned === null && row.bought)
  return { titles: rows.map((row) => row.title), amount: rows.reduce((sum, row) => sum + row.cost, 0) }
}

/** My side of the event: owed to me (positive) or owed by me (negative), and the people the money goes through. */
export function myBalance(view: SharedEventView): number {
  const mine = view.mine
  if (!mine) return 0
  return num(mine.owed_to_me) - num(mine.i_owe)
}

/** How many purchases the event has. */
export const purchaseCount = (view: SharedEventView) =>
  liveItems(view).reduce((sum, item) => sum + item.purchases.length, 0)

/**
 * Which settlement a payment of «Кто кому» is (`settle_shared` goes through the organizer): the participant who is not
 * the organizer, and which way the money goes relative to the organizer.
 */
export function settleSide(
  row: Pick<TransferRow, 'from' | 'to'>,
  organizer: string,
): { participant: string; direction: SettleDirection } {
  if (row.from === organizer) return { participant: row.to, direction: 'from_organizer' }
  return { participant: row.from, direction: 'to_organizer' }
}

/** Whether a payment moves money of mine (a transfer from or to a wallet is possible), or only sets off others' debts. */
export const touchesMe = (row: Pick<TransferRow, 'from' | 'to'>) => row.from === ME || row.to === ME
