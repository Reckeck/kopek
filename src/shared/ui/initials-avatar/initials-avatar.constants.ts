/** Legal forms that open or close a company's name («ООО «Рассвет»», «Acme Ltd»): never its initials. */
const LEGAL_FORMS = new Set([
  'ооо',
  'оао',
  'зао',
  'пао',
  'ао',
  'нао',
  'ип',
  'нко',
  'ано',
  'тоо',
  'чуп',
  'уп',
  'од',
  'фгуп',
  'муп',
  'llc',
  'ltd',
  'inc',
  'corp',
  'co',
  'gmbh',
  'ag',
  'sa',
  'srl',
  'bv',
  'nv',
  'plc',
  'doo',
  'd.o.o',
  'oy',
  'ab',
  'as',
])

/** A word stripped of the quotes, dots and dashes around it («Рассвет»» -> Рассвет). */
const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/**
 * `Alexey Petrov` -> `AP`; one word gives one letter, an empty name a dash. A company's legal form and the quotes around
 * its name are left out: `ООО «Рассвет»` -> `Р`, `ИП Иванов Иван` -> `ИИ`. A name that is only a legal form keeps it.
 */
export function initialsOf(name: string): string {
  const words = name
    .split(/[\s,]+/)
    .map(bare)
    .filter(Boolean)
  if (!words.length) return '-'
  const named = words.filter((word) => !LEGAL_FORMS.has(word.toLowerCase()))
  const source = named.length ? named : words
  return source
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
}
