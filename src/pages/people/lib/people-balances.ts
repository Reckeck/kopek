/** One person on «Балансы» (board 847604): what is between us, in the base currency. */
export interface DebtRow {
  id: string
  name: string
  /** Positive: they owe me; negative: I owe them; zero: settled. */
  net: number
  receivable: number
  payable: number
  /** The nearest due date of the debt's terms, `YYYY-MM-DD`. */
  due: string | null
  /** What the debt is for, from its terms («до зарплаты», «кафе и займ»). */
  note: string
  missingRate: boolean
}

export type DebtSide = 'owesMe' | 'iOwe' | 'settled'

const number = (value: string | null | undefined) => Number(value ?? 0) || 0

/** Which way the debt goes. */
export function debtSide(net: number): DebtSide {
  if (net > 0) return 'owesMe'
  if (net < 0) return 'iOwe'
  return 'settled'
}

/** The list's colour of a sum: green what they owe, red what I owe, ink when settled. */
export function debtTone(net: number): 'positive' | 'negative' | 'ink' {
  const side = debtSide(net)
  if (side === 'owesMe') return 'positive'
  return side === 'iOwe' ? 'negative' : 'ink'
}

function termsOf(terms: readonly DebtTerms[], contactId: string): { due: string | null; note: string } {
  const own = terms.filter((entry) => entry.contact_id === contactId)
  const dated = own
    .filter((entry) => entry.due_at)
    .sort((left, right) => String(left.due_at).localeCompare(String(right.due_at)))
  const first = dated[0] ?? own[0]
  return { due: first?.due_at ?? null, note: own.map((entry) => entry.note.trim()).find(Boolean) ?? '' }
}

/**
 * The people with a debt either way, from the contact summaries: the ones who owe me first (largest first), then the
 * ones I owe, then the settled ones whose debts cancel out. Archived contacts and people with no debt are left out.
 */
export function debtRows(
  contacts: readonly Contact[],
  summaries: readonly ContactSummary[],
  terms: readonly DebtTerms[],
): DebtRow[] {
  const byId = new Map(contacts.filter((contact) => !contact.archived).map((contact) => [contact.id, contact]))
  const rows = summaries.flatMap((summary) => {
    const contact = byId.get(summary.contact_id)
    const receivable = number(summary.receivable_base)
    const payable = number(summary.payable_base)
    if (!contact || (receivable === 0 && payable === 0)) return []
    return [
      {
        id: contact.id,
        name: contact.name,
        net: receivable - payable,
        receivable,
        payable,
        missingRate: summary.missing_rate,
        ...termsOf(terms, contact.id),
      },
    ]
  })
  const rank = (row: DebtRow) => ({ owesMe: 0, iOwe: 1, settled: 2 })[debtSide(row.net)]
  return rows.sort(
    (left, right) =>
      rank(left) - rank(right) || Math.abs(right.net) - Math.abs(left.net) || left.name.localeCompare(right.name),
  )
}

/** «Вам должны» and «Вы должны» over everyone (the two tiles). */
export function debtTotals(summaries: readonly ContactSummary[]): { owedToMe: number; iOwe: number } {
  return summaries.reduce(
    (sum, summary) => ({
      owedToMe: sum.owedToMe + number(summary.receivable_base),
      iOwe: sum.iOwe + number(summary.payable_base),
    }),
    { owedToMe: 0, iOwe: 0 },
  )
}

/** What makes up a person's debt (board 848546 «5 000 ₽ займ + 620 ₽ за кафе»): the loans and each open event's share. */
export interface DebtPart {
  kind: 'loan' | 'event'
  amount: number
  currency: string
  title: string
  /** The shared event an `event` part comes from: its title leads there. */
  eventId?: string
}

/**
 * The loan part is what the events do not explain, in the base currency. An event in another currency cannot be taken
 * out of a base sum, so then nothing is split. Only the parts on the debt's side are listed; one part alone says nothing.
 */
export function debtParts(net: number, events: readonly ContactEventBalance[], base: string): DebtPart[] {
  const side = Math.sign(net)
  const open = events.filter(
    (event) => event.status !== 'closed' && Math.sign(number(event.amount)) === side && side !== 0,
  )
  const eventParts: DebtPart[] = open.map((event) => ({
    kind: 'event',
    amount: Math.abs(number(event.amount)),
    currency: event.currency,
    title: event.title,
    eventId: event.event_id,
  }))
  if (open.some((event) => event.currency.toLowerCase() !== base.toLowerCase())) return []
  const loan = Math.abs(net) - open.reduce((sum, event) => sum + Math.abs(number(event.amount)), 0)
  const parts: DebtPart[] =
    loan > 0.005 ? [{ kind: 'loan', amount: loan, currency: base, title: '' }, ...eventParts] : eventParts
  return parts.length > 1 ? parts : []
}
