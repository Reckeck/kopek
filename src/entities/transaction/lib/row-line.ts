import { type TxLegView, accountContactId, accountStoreId, txMeta, txRouteSides } from '@/shared/lib/transactions'

/** The names the line needs, from the list's context. */
export interface RowLineNames {
  sideLabel: (side: AccountRef) => string
  contactName: (id: string) => string
}

export interface RowLineInput {
  /** The row's kind, a move between own wallets already read as `transfer`. */
  kind: TxKind | 'transfer'
  /** The row's title: a side that only repeats it (`Олег` of «Олег вернул долг») is not said again. */
  title: string
  /** The wallet whose history this is; then `lead` is the day and a move reads `→ X` / `← X`. */
  storeId: string | null
  /** What opens the line: the wallet (`Тинькофф`) in the full list, the day in a wallet's card. */
  lead: string
}

const same = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase()

/**
 * The one short line under a row's title (boards 438602, 437738, 459404, 386151): the wallet and the
 * other side, `Тинькофф · Пятёрочка`; a move `Тинькофф → Наличные`; no note, no rate. A contact's account
 * reads as the contact's name. What an exchange gave follows it as a `<Money>` of the row (`· 45 000 ₽`).
 */
export function rowLine(tx: Transaction, input: RowLineInput, names: RowLineNames): string {
  const { from, to } = txRouteSides(tx)
  const label = (side: AccountRef) => {
    const contact = accountContactId(side)
    return contact ? names.contactName(contact) : names.sideLabel(side)
  }
  const contactId = txMeta(tx).contact_id
  const contact = contactId ? names.contactName(contactId) : ''
  const parts = lineParts(input, from, to, label, contact)
  return parts.filter((part, index) => part && parts.indexOf(part) === index && !same(part, input.title)).join(' · ')
}

function lineParts(
  input: RowLineInput,
  from: AccountRef | null,
  to: AccountRef | null,
  label: (side: AccountRef) => string,
  contact: string,
): string[] {
  const { kind, lead, storeId, title } = input
  if (kind === 'payment' && to) return [lead, label(to)]
  if (kind === 'topup' && from) return [lead, label(from)]
  if (from && to) {
    if (storeId) return [lead, accountStoreId(from) === storeId ? `→ ${label(to)}` : `← ${label(from)}`]
    const [start, end] = [label(from), label(to)]
    // «Олег вернул долг»: the title already names the contact, the line keeps the wallet.
    if (same(start, title)) return [end]
    if (same(end, title)) return [start]
    return [`${start} → ${end}`]
  }
  const side = from ?? to
  return [lead, side ? label(side) : contact]
}

/**
 * An exchange in the full list shows what came in on the right (`480 USDT`) and says what went out in the
 * line (board 438602): one leg out and one in, of different assets. Anything else keeps its legs.
 */
export function exchangeLegs(legs: TxLegView[]): { shown: TxLegView[]; given: TxLegView | null } {
  const out = legs.filter((leg) => Number(leg.amount) < 0)
  const into = legs.filter((leg) => Number(leg.amount) > 0)
  if (out.length === 1 && into.length === 1 && out[0].asset.symbol !== into[0].asset.symbol)
    return { shown: into, given: out[0] }
  return { shown: legs, given: null }
}
