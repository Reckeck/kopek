import { shallowRef } from 'vue'

import { dateFormat } from './format'

/**
 * The zone the core cuts calendar days in: `settings.app.timezone` when it is set, else the webview's own.
 * The settings store keeps it current; the day helpers (`localDay`, `localDate`, `dayKey`, the period presets) read it.
 */
const appZone = shallowRef<string | null>(null)

export function setAppZone(zone: string | null | undefined): void {
  appZone.value = zone || null
}

/** Year, month (0-based) and day of `moment` in the effective zone. */
export function zonedParts(moment: Date): { year: number; month: number; day: number } {
  const zone = appZone.value
  if (zone) {
    try {
      const parts = dateFormat(
        { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' },
        'en-CA',
      ).formatToParts(moment)
      const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value)
      return { year: pick('year'), month: pick('month') - 1, day: pick('day') }
    } catch {
      // An unknown zone name: the webview's own zone stays the fallback.
    }
  }
  return { year: moment.getFullYear(), month: moment.getMonth(), day: moment.getDate() }
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `YYYY-MM-DD` of `moment` in the effective zone. */
export function zonedDay(moment: Date): string {
  const { year, month, day } = zonedParts(moment)
  return `${year}-${pad(month + 1)}-${pad(day)}`
}
