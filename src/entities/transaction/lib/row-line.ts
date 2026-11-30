import { decimalAdd } from '@/shared/lib/decimal'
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
  /** The entity `lead` names (the row's own wallet), linked in the line; none in a wallet's own history. */
  leadTarget?: EntityRef | null
  /** The word before whom an exchange went through (`через`, Q80); without it the line does not say so. */
  via?: string
}

/** A run of the line's text; `target` — the account or the contact it names, which the row may link. */
export interface RowLinePiece {
  text: string
  target?: EntityRef
}

/** One `·`-separated part of the line: `Тинькофф`, or `Тинькофф → Наличные` (three pieces). */
export type RowLinePart = RowLinePiece[]

const same = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase()
const partText = (part: RowLinePart) => part.map((piece) => piece.text).join('')

/**
 * The one short line under a row's title (boards 438602, 437738, 459404, 386151): the wallet and the
 * other side, `Тинькофф · Пятёрочка`; a move `Тинькофф → Наличные`; no note, no rate. A contact's account
 * reads as the contact's name. What an exchange gave follows it as a `<Money>` of the row (`· 45 000 ₽`).
 */
export function rowLine(tx: Transaction, input: RowLineInput, names: RowLineNames): string {
  return rowLineParts(tx, input, names).map(partText).join(' · ')
}

/** `rowLine` in parts and pieces: the accounts and contacts it names keep their entity (LINKS-AUDIT §4). */
export function rowLineParts(tx: Transaction, input: RowLineInput, names: RowLineNames): RowLinePart[] {
  const { from, to } = txRouteSides(tx)
  const label = (side: AccountRef): RowLinePiece => {
    const contact = accountContactId(side)
    if (contact) return { text: names.contactName(contact), target: { kind: 'contact', id: contact } }
    const store = accountStoreId(side)
    return store
      ? { text: names.sideLabel(side), target: { kind: 'store', id: store } }
      : { text: names.sideLabel(side) }
  }
  const contactId = txMeta(tx).contact_id
  const contact: RowLinePart = contactId
    ? [{ text: names.contactName(contactId), target: { kind: 'contact', id: contactId } }]
    : []
  const lead: RowLinePart = input.lead
    ? [input.leadTarget ? { text: input.lead, target: input.leadTarget } : { text: input.lead }]
    : []
  const also = receivedAlso(tx).map(label)
  const parts = lineParts(input, lead, from, to, label, contact)
  // Q125: «Карта RUB → Krugthai + Cash» — the other wallets an exchange was received on follow the first.
  if (also.length) {
    const route = parts.find((part) => part.some((piece) => piece.text.includes('→')))
    route?.push(...also.flatMap((piece) => [{ text: ' + ' }, piece]))
  }
  if (input.kind === 'convert' && input.via && contact.length) parts.push([{ text: `${input.via} ` }, ...contact])
  const texts = parts.map(partText)
  return parts.filter(
    (_part, index) => texts[index] && texts.indexOf(texts[index]) === index && !same(texts[index], input.title),
  )
}

/** An exchange's receiving wallets after the first (Q125), as account sides. */
function receivedAlso(tx: Transaction): AccountRef[] {
  if (!('convert' in tx)) return []
  return (tx.convert.to_parts ?? []).slice(1).map((part) => ({ store: part.store_id }))
}

function lineParts(
  input: RowLineInput,
  lead: RowLinePart,
  from: AccountRef | null,
  to: AccountRef | null,
  label: (side: AccountRef) => RowLinePiece,
  contact: RowLinePart,
): RowLinePart[] {
  const { kind, storeId, title } = input
  if (kind === 'payment' && to) return [lead, [label(to)]]
  if (kind === 'topup' && from) return [lead, [label(from)]]
  if (from && to) {
    if (storeId)
      return [lead, accountStoreId(from) === storeId ? [{ text: '→ ' }, label(to)] : [{ text: '← ' }, label(from)]]
    const [start, end] = [label(from), label(to)]
    // «Олег вернул долг»: the title already names the contact, the line keeps the wallet.
    if (same(start.text, title)) return [[end]]
    if (same(end.text, title)) return [[start]]
    return [[start, { text: ' → ' }, end]]
  }
  const side = from ?? to
  return [lead, side ? [label(side)] : contact]
}

/**
 * An exchange in the full list shows what came in on the right (`480 USDT`) and says what went out in the
 * line (board 438602): one leg out and one in, of different assets. Anything else keeps its legs.
 */
export function exchangeLegs(legs: TxLegView[]): { shown: TxLegView[]; given: TxLegView | null } {
  const out = legs.filter((leg) => Number(leg.amount) < 0)
  const into = legs.filter((leg) => Number(leg.amount) > 0)
  const oneAsset = into.length > 0 && into.every((leg) => leg.asset.symbol === into[0].asset.symbol)
  if (out.length !== 1 || !oneAsset || out[0].asset.symbol === into[0].asset.symbol) return { shown: legs, given: null }
  // Q125: received on several wallets, the row shows the total (`26 000 ฿`).
  const total = into.reduce((sum, leg) => decimalAdd(sum, leg.amount) ?? sum, '0')
  return { shown: [{ ...into[0], amount: total }], given: out[0] }
}
