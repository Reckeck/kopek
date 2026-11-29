/**
 * `When` of a reminder as one choice (Auto-2 · 10): `Every 10th` reads
 * better than `every 1 month` next to a date. The day, the weekday and the
 * date come from the reminder's first date; anything else is `Other interval`.
 */
export type WhenPreset = 'once' | RepeatUnit | 'custom'

export const WHEN_PRESETS: WhenPreset[] = ['once', 'day', 'week', 'month', 'year', 'custom']

/** The preset a saved repeat reads as: every 2 weeks is a custom interval. */
export function presetOf(repeat: ReminderRepeat | null | undefined): WhenPreset {
  if (!repeat) return 'once'
  return repeat.every === 1 ? repeat.unit : 'custom'
}

/** The repeat a preset saves; a custom one takes its own count and unit. */
export function repeatOf(preset: WhenPreset, custom: ReminderRepeat): ReminderRepeat | null {
  if (preset === 'once') return null
  if (preset === 'custom')
    return { every: Math.max(1, Math.min(999, Math.round(custom.every) || 1)), unit: custom.unit }
  return { every: 1, unit: preset }
}

/** The sheet's quick picks (board 483316): «Через 10 минут», «Через час», «Завтра в 9:00». */
export const QUICK_DUES = ['tenMinutes', 'hour', 'tomorrow'] as const
export type QuickDue = (typeof QUICK_DUES)[number]

const pad = (value: number) => String(value).padStart(2, '0')
const dayOf = (moment: Date) => `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`

/** The local date and time a quick pick sets, from `now`. */
export function quickDue(kind: QuickDue, now: Date = new Date()): { date: string; time: string } {
  if (kind === 'tomorrow')
    return { date: dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)), time: '09:00' }
  const moment = new Date(now.getTime() + (kind === 'hour' ? 60 : 10) * 60_000)
  return { date: dayOf(moment), time: `${pad(moment.getHours())}:${pad(moment.getMinutes())}` }
}
