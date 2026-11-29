import { dayAndTime } from '@/shared/lib/day-time'
import { numberFormat } from '@/shared/lib/format'

/** The newest copy of a list, or none. */
export function lastBackup(backups: readonly VaultBackup[]): VaultBackup | null {
  return backups.reduce<VaultBackup | null>(
    (best, item) => (!best || item.modified_at > best.modified_at ? item : best),
    null,
  )
}

/** The copies newest first, as the «Копии» card lists them (board 395663). */
export function newestFirst(backups: readonly VaultBackup[]): VaultBackup[] {
  return [...backups].sort((left, right) => right.modified_at.localeCompare(left.modified_at))
}

/** All the copies together, in bytes («12 копий · 86 МБ»). */
export function totalSize(backups: readonly VaultBackup[]): number {
  return backups.reduce((sum, item) => sum + item.size_bytes, 0)
}

/** «вчера, 23:00», «17 ноября, 23:00»: when a copy was made, the way the boards say it (395663). */
export function backupWhen(iso: string, locale: string, now = new Date()): string {
  return dayAndTime(new Date(iso), locale, now)
}

/** «7,2 МБ»: a size in the unit a person reads. */
export function formatSize(bytes: number, locale: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return numberFormat(
    {
      style: 'unit',
      unit: units[unit],
      unitDisplay: 'short',
      maximumFractionDigits: 1,
    },
    locale,
  ).format(value)
}
