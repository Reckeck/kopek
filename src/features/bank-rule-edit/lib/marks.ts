/** Marks on the pieces of a notification: one tap puts a mark, a tap on a mark takes it off. */

export type MarkPart = 'title' | 'text'

/** A run of pieces with one mark, or a single piece without one. */
export interface MarkRun {
  from: number
  text: string
  field: BankField | null
}

/** The marks the user puts, in the order they matter. */
export const MARK_FIELDS: BankField[] = ['amount', 'currency', 'merchant', 'mask', 'balance', 'any']

const blank = (text: string) => text.trim() === ''
const isWord = (text: string) => /[\p{L}\p{N}]/u.test(text)

/** Whether a mark can stand on a piece: a sum only on a number, a currency on its sign or code. */
export function markFits(field: BankField, text: string): boolean {
  switch (field) {
    case 'amount':
    case 'balance':
      return /\d/.test(text)
    case 'mask':
      return /^\d{2,6}$/.test(text)
    case 'currency':
      return /^(?:\p{Sc}|[A-Z]{3}|[Рр](?:уб)?\.?)$/u.test(text)
    default:
      return isWord(text)
  }
}

/** The pieces as they are shown: a marked run is one chip. Space at the edges of a run stays outside it in the rule anyway. */
export function runsOf(pieces: readonly BankPiece[]): MarkRun[] {
  const runs: MarkRun[] = []
  pieces.forEach((piece, index) => {
    const last = runs.at(-1)
    if (piece.field && last?.field === piece.field) last.text += piece.text
    else runs.push({ from: index, text: piece.text, field: piece.field })
  })
  return runs
}

const withoutField = (pieces: readonly BankPiece[], field: BankField) =>
  pieces.map((piece) => (piece.field === field ? { ...piece, field: null } : piece))

/** The pieces between the shop's mark and a tapped word, both ends included; none when another mark stands between. */
function stretch(pieces: readonly BankPiece[], index: number): [number, number] | null {
  const marked = pieces.flatMap((piece, at) => (piece.field === 'merchant' ? [at] : []))
  const [first, last] = [marked[0], marked.at(-1)]
  if (first === undefined || last === undefined) return null
  const range: [number, number] = [Math.min(first, index), Math.max(last, index)]
  const free = pieces.slice(range[0], range[1] + 1).every((piece) => !piece.field || piece.field === 'merchant')
  return free ? range : null
}

/** Marks a piece. A mark stands in one place of the notification, so it moves; only a shop grows to the tapped word, and «changes» may stand anywhere. */
export function putMark(draft: BankRuleDraft, part: MarkPart, index: number, field: BankField): BankRuleDraft {
  const range = field === 'merchant' ? stretch(draft[part], index) : null
  const [from, to] = range ?? [index, index]
  const cleared =
    field === 'any'
      ? { title: draft.title, text: draft.text }
      : { title: withoutField(draft.title, field), text: withoutField(draft.text, field) }
  return {
    ...draft,
    ...cleared,
    [part]: cleared[part].map((piece, at) => (at >= from && at <= to ? { ...piece, field } : piece)),
  }
}

/** Takes off the mark that starts at a piece. */
export function dropMark(draft: BankRuleDraft, part: MarkPart, from: number): BankRuleDraft {
  const field = draft[part][from]?.field
  let inside = true
  return {
    ...draft,
    [part]: draft[part].map((piece, at) => {
      if (at < from) return piece
      inside = inside && piece.field === field
      return inside ? { ...piece, field: null } : piece
    }),
  }
}

export const hasMark = (draft: BankRuleDraft, field: BankField): boolean =>
  [...draft.title, ...draft.text].some((piece) => piece.field === field)

/** A saved template as text and marks, to show a rule without its braces. */
export function templateParts(template: string): MarkRun[] {
  return template
    .split(/(\{\w+\})/)
    .filter((part) => part !== '')
    .map((part, from) => {
      const field = MARK_FIELDS.find((name) => part === `{${name}}`)
      return { from, text: field ? '' : part, field: field ?? null }
    })
}

export { blank as isBlank, isWord }
