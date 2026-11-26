import { dateFormat } from '@/shared/lib/format'

const DAY_MS = 86_400_000

/**
 * When an operation happened, under the card's amount (board 438825): `вчера, 17 ноября, 22:14`,
 * `сегодня, 18 ноября, 09:05`, else `16 ноября, 12:30`; a past year is named (`3 марта 2025, 10:00`).
 */
export function txWhen(stamp: string, words: { today: string; yesterday: string }, now = new Date()): string {
  const at = new Date(stamp)
  if (Number.isNaN(at.getTime())) return ''
  const noon = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime()
  const back = Math.round((noon(now) - noon(at)) / DAY_MS)
  const word = back === 0 ? words.today : back === 1 ? words.yesterday : ''
  const sameYear = at.getFullYear() === now.getFullYear()
  const day = dateFormat({ day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }).format(at)
  const time = dateFormat({ hour: '2-digit', minute: '2-digit' }).format(at)
  return [word.toLowerCase(), day.replace(/\s*г\.$/, ''), time].filter(Boolean).join(', ')
}
