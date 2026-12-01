/**
 * One planned or in-transit item as a row (redesign v3.4, ADR 06): what it is from the reader's side, when, how much
 * and what the sum means there. `side` is the account (or goal) the row is shown on: money coming to it or leaving it.
 */
export type ExpectedSide = 'in' | 'out'
export type ExpectedMark = 'transit' | 'planned' | 'refund'

export interface ExpectedLine {
  id: string
  title: string
  subtitle: string
  /** Signed from the side's view: + coming, − leaving. */
  amount: number
  currency: string
  /** «ожидается» for money coming, «отложено» for a reserved one leaving. */
  caption: string | null
  mark: ExpectedMark
  overdue: boolean
}

type Translate = (key: string, params?: Record<string, unknown>) => string
type DayFormat = (iso: string) => string

const OPEN: readonly ExpectedState[] = ['planned', 'in_transit']

export const isOpenExpected = (item: Pick<ExpectedItem, 'state'>) => OPEN.includes(item.state)

/** `5 дек` for one day, `25–30 ноя` for a window. */
function when(item: ExpectedItem, day: DayFormat): string {
  return item.earliest === item.latest ? day(item.earliest) : `${day(item.earliest)} – ${day(item.latest)}`
}

function subtitleOf(view: ExpectedView, t: Translate, day: DayFormat): string {
  if (view.overdue) return t('expected.row.overdue', { date: day(view.latest) })
  if (view.state === 'in_transit') return t('expected.row.transit', { date: day(view.latest) })
  return t('expected.row.planned', { date: when(view, day) })
}

function titleOf(view: ExpectedView, side: ExpectedSide, names: ReadonlyMap<string, string>, t: Translate): string {
  if (side === 'out') return t('expected.row.to', { name: names.get(view.to_store_id) ?? '…' })
  const from = view.from && 'store' in view.from ? names.get(view.from.store) : null
  if (from) return t('expected.row.from', { name: from })
  return view.note || t(`expected.kind.${view.kind}`)
}

export function expectedLine(
  view: ExpectedView,
  side: ExpectedSide,
  names: ReadonlyMap<string, string>,
  t: Translate,
  day: DayFormat,
): ExpectedLine {
  const amount = Number(view.amount)
  return {
    id: view.id,
    title: titleOf(view, side, names, t),
    subtitle: subtitleOf(view, t, day),
    amount: side === 'in' ? amount : -amount,
    currency: view.asset.symbol,
    caption: side === 'in' ? t('expected.row.expected') : view.reserve ? t('expected.row.reserved') : null,
    mark: view.kind === 'refund' ? 'refund' : view.state === 'in_transit' ? 'transit' : 'planned',
    overdue: view.overdue,
  }
}

/** The open items that reach or leave any of `storeIds`, each with its side; an item between two of them is left out. */
export function itemsAround(views: readonly ExpectedView[], storeIds: ReadonlySet<string>) {
  return views.filter(isOpenExpected).flatMap((view) => {
    const into = storeIds.has(view.to_store_id)
    const from = view.from && 'store' in view.from && storeIds.has(view.from.store)
    if (into === Boolean(from)) return []
    return [{ view, side: (into ? 'in' : 'out') as ExpectedSide }]
  })
}

/**
 * «Что будет на счёте» (board «Account — planned and expected»): the balance now, then after each open item in its
 * latest date order — what the account holds once it went out or came in.
 */
export function balanceSteps(balance: number, around: ReturnType<typeof itemsAround>) {
  const ordered = [...around].sort((left, right) => left.view.latest.localeCompare(right.view.latest))
  let running = balance
  return ordered.map(({ view, side }) => {
    running += side === 'in' ? Number(view.amount) : -Number(view.amount)
    return { view, side, balance: running }
  })
}
