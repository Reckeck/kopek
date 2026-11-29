// check-ui-ignore intl-cache: the relative-day words are cached below, the dates come from `dateFormat`
import { TIME_CYCLE, dateFormat } from '@/shared/lib/format'

const relatives = new Map<string, Intl.RelativeTimeFormat>()
const DAY_MS = 86_400_000

function relative(locale: string): Intl.RelativeTimeFormat {
  let format = relatives.get(locale)
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    relatives.set(locale, format)
  }
  return format
}

/** Whole calendar days from `date` to `now`: 0 today, 1 yesterday. */
function daysAgo(date: Date, now: Date): number {
  const dayOf = (value: Date) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())
  return Math.round((dayOf(now) - dayOf(date)) / DAY_MS)
}

/** «сегодня», «вчера», else «17 ноября». */
export function dayWord(date: Date, locale: string, now = new Date()): string {
  const days = daysAgo(date, now)
  if (days === 0 || days === 1) return relative(locale).format(-days, 'day')
  return dateFormat({ day: 'numeric', month: 'long' }, locale).format(date)
}

/** «вчера, 23:10», «12 ноября, 18:40»: a moment the way the settings boards say it. */
export function dayAndTime(date: Date, locale: string, now = new Date()): string {
  const time = dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: TIME_CYCLE }, locale).format(date)
  return `${dayWord(date, locale, now)}, ${time}`
}
