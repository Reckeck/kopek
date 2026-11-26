import { dateFormat } from '@/shared/lib/format'

const DAY_MS = 86_400_000

/**
 * A day header of the operations list (board 438602): `Сегодня, 18 ноября`, `Вчера, 17 ноября`,
 * else `Понедельник, 16 ноября`. `today` and `yesterday` are the words of the UI language.
 */
export function dayHeading(day: string, words: { today: string; yesterday: string }, now = new Date()): string {
  const date = new Date(`${day.slice(0, 10)}T12:00:00`)
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  const back = Math.round((noon.getTime() - date.getTime()) / DAY_MS)
  const dayMonth = dateFormat({ day: 'numeric', month: 'long' }).format(date)
  const lead = back === 0 ? words.today : back === 1 ? words.yesterday : dateFormat({ weekday: 'long' }).format(date)
  return `${lead.charAt(0).toUpperCase()}${lead.slice(1)}, ${dayMonth}`
}

/**
 * The day of a compact row (boards 386151, 459404): `сегодня`, `вчера`, else `17 ноября`.
 * `stamp` is an ISO time, read in local time.
 */
export function shortDay(stamp: string, words: { today: string; yesterday: string }, now = new Date()): string {
  const at = new Date(stamp)
  const date = new Date(at.getFullYear(), at.getMonth(), at.getDate(), 12)
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  const back = Math.round((noon.getTime() - date.getTime()) / DAY_MS)
  if (back === 0) return words.today.toLowerCase()
  if (back === 1) return words.yesterday.toLowerCase()
  return dateFormat({ day: 'numeric', month: 'long' }).format(date)
}
