// check-ui-ignore intl-cache: the relative-time formatter is cached per locale below
/** Helpers of the read-only JSON tree: value kinds, paths, sizes. Pure. */

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

/** What a masked value reads as (`vault_browser::mask::MASK`): never revealed, never copied. */
export const MASK = '••••••'

export type JsonKind = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object' | 'masked'

export function kindOf(value: JsonValue): JsonKind {
  if (value === null) return 'null'
  if (value === MASK) return 'masked'
  if (Array.isArray(value)) return 'array'
  return typeof value as JsonKind
}

/** Colour of a leaf by its type (tokens only). */
export const KIND_CLASS: Record<JsonKind, string> = {
  null: 'text-muted-foreground italic',
  boolean: 'text-warning',
  number: 'text-money-transfer',
  string: 'text-success',
  masked: 'text-muted-foreground',
  array: 'text-muted-foreground',
  object: 'text-muted-foreground',
}

const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/

/** `transactions[12].amount`: a child's path from its parent's. */
export function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`
  return PLAIN_KEY.test(key) ? (parent ? `${parent}.${key}` : key) : `${parent}[${JSON.stringify(key)}]`
}

/** The path of a record: `stores[3]`, or the collection itself for a single. */
export function recordPath(collection: string, index: number | null): string {
  return index === null ? collection : childPath(collection, index)
}

export function entriesOf(value: JsonValue): [string | number, JsonValue][] {
  if (Array.isArray(value)) return value.map((item, index) => [index, item])
  if (value !== null && typeof value === 'object') return Object.entries(value)
  return []
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/

export const isIsoTime = (text: string) => ISO_TIME.test(text)

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
]

const relatives = new Map<string, Intl.RelativeTimeFormat>()

function relativeFormat(locale: string): Intl.RelativeTimeFormat {
  let format = relatives.get(locale)
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    relatives.set(locale, format)
  }
  return format
}

/** «3 days ago» for an ISO time, in the given locale. */
export function relativeTime(iso: string, locale: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  if (Number.isNaN(seconds)) return ''
  const format = relativeFormat(locale)
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit)
  }
  return format.format(seconds, 'second')
}

/** `48.2 KB`: a byte count in binary units, one decimal from a kilobyte up. */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`
}

/** Strings longer than this are cut until «show all». */
export const LONG_STRING = 160
/** Children of one object or array drawn at once; the rest by «show more». */
export const CHILD_PAGE = 100
