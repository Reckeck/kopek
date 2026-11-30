/** One line of «Что будет происходить», cut into text and links to the entities it names (Q130). */

type Translate = (key: string, params?: Record<string, unknown>) => string

export type Names = {
  store: (id: string) => string
  category: (key: string) => string
  contact: (id: string) => string
  /** The currency an account is kept in (Q72), if it has one. */
  storeCurrency?: (id: string) => string | null
}

/** An entity the line names: shown as its name, opens its card. */
export type Named = { ref: EntityRef; name: string }

export type StepPart = { text: string } | { text: string; link: EntityRef }

const MARK = '\u0001'
const MARKED = new RegExp(`${MARK}(\\d+)${MARK}`)
/** A preposition left at the end when its place is unknown: «расход с», «доход на», «payment from». */
const DANGLING = /\s+(?:→|с|на|по|from|to|at|on)$/

/**
 * `key` said with `params`; a named entity becomes a link, an empty one leaves no dangling arrow or preposition
 * («перевод → Подушка», «расход»).
 */
export function phrase(key: string, params: Record<string, Named | string>, t: Translate): StepPart[] {
  const named: Named[] = []
  const said: Record<string, string> = {}
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'string') said[name] = value
    else if (value.name) said[name] = `${MARK}${named.push(value) - 1}${MARK}`
    else said[name] = ''
  }
  let text = t(key, said).replace(/\s+/g, ' ').trim()
  text = text.replace(/\s→(\s→)+/g, ' →').replace(/^→\s*/, '')
  while (DANGLING.test(text)) text = text.replace(DANGLING, '')
  const pieces = text.split(MARKED)
  return pieces
    .map((piece, index): StepPart => {
      const entity = index % 2 ? named[Number(piece)] : undefined
      return entity ? { text: entity.name, link: entity.ref } : { text: piece }
    })
    .filter((part) => part.text !== '')
}

/** The line as plain text (tests, the row's accessible name). */
export const phraseText = (parts: StepPart[]): string => parts.map((part) => part.text).join('')
