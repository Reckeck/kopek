import type { DebtMove } from './debt-moves'

/** A debt move with the person it was with. */
export interface PersonMove extends DebtMove {
  contactId: string
}

/** One month of «Долги по месяцам» (board 858694): what was owed both ways at its end, and the balance. */
export interface DebtMonth {
  /** `YYYY-MM`. */
  month: string
  owedToMe: number
  iOwe: number
  /** Owed to me minus what I owe. */
  balance: number
}

const pad = (value: number) => String(value).padStart(2, '0')

/** The `count` months up to and including the one of `today` (`YYYY-MM-DD`), oldest first. */
export function lastMonths(today: string, count: number): string[] {
  const [year, month] = today.split('-').map(Number) as [number, number]
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, month - 1 - (count - 1 - index), 1)
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
  })
}

/** The first moment after a month, as an RFC 3339 prefix that sorts after every moment of it. */
function afterMonth(month: string): string {
  const [year, number] = month.split('-').map(Number) as [number, number]
  const next = new Date(Date.UTC(year, number, 1))
  return next.toISOString()
}

/**
 * Each person's debt now (`nets`, positive: they owe me) walked back through the moves made after a month's end
 * gives what they owed at that end; the people who owed me add up to «Вам должны», the others to «Вы должны».
 */
export function debtHistory(
  nets: ReadonlyMap<string, number>,
  moves: readonly PersonMove[],
  months: readonly string[],
): DebtMonth[] {
  return months.map((month) => {
    const end = afterMonth(month)
    let owedToMe = 0
    let iOwe = 0
    for (const [contactId, net] of nets) {
      const later = moves.filter((move) => move.contactId === contactId && move.at >= end)
      const then = net - later.reduce((sum, move) => sum + move.change, 0)
      if (then > 0) owedToMe += then
      else iOwe -= then
    }
    return { month, owedToMe, iOwe, balance: owedToMe - iOwe }
  })
}

const DAY_MS = 86_400_000

/**
 * When the debt took its side (board 858694 «Кто дольше всех», the «с 12 окт» of «Балансы»): the last move that took the
 * balance off zero or across it. `null` when the moves do not explain it (an event's share).
 */
export function debtSince(net: number, own: readonly DebtMove[]): string | null {
  if (net === 0 || !own.length) return null
  let balance = net - own.reduce((sum, move) => sum + move.change, 0)
  let since: string | null = null
  for (const move of own) {
    const before = balance
    balance += move.change
    if (Math.sign(balance) === Math.sign(net) && Math.sign(before) !== Math.sign(net)) since = move.at
  }
  return since
}

/** How many days the debt has stood on its side; `null` when the moves do not date it. */
export function debtAgeDays(net: number, own: readonly DebtMove[], now: number): number | null {
  const since = debtSince(net, own)
  return since ? Math.max(0, Math.floor((now - Date.parse(since)) / DAY_MS)) : null
}

/** What «Балансы» says of a person beside the side of the debt: how many debt operations and since when. */
export interface DebtFacts {
  count: number
  since: string | null
}

/** Each person's debt facts from their moves (oldest first); people without a move are left out. */
export function debtFacts(nets: ReadonlyMap<string, number>, moves: readonly PersonMove[]): Map<string, DebtFacts> {
  const facts = new Map<string, DebtFacts>()
  for (const [contactId, net] of nets) {
    const own = moves.filter((move) => move.contactId === contactId)
    if (own.length) facts.set(contactId, { count: own.length, since: debtSince(net, own) })
  }
  return facts
}
