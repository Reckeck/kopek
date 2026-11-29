import { dayAndTime } from '@/shared/lib/day-time'

/** «вчера, 23:10», «12 ноября, 18:40»: when a vault was last opened (`last_opened`, Unix seconds); empty without one. */
export function openedAt(lastOpened: string, locale: string, now = new Date()): string {
  const seconds = Number(lastOpened)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return dayAndTime(new Date(seconds * 1000), locale, now)
}
