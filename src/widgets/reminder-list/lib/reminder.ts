import { i18n } from '@/shared/config/i18n'
import { dateFormat, formatDayMonth, TIME_CYCLE } from '@/shared/lib/format'

export type ReminderGroup = 'overdue' | 'today' | 'later' | 'done'

/** When it comes next: its date, or the end of its snooze. */
export const dueOf = (reminder: Reminder) =>
  reminder.snoozed_until && reminder.snoozed_until > reminder.due_at ? reminder.snoozed_until : reminder.due_at

/** Which heading a reminder goes under: what is late first, then today, then the rest. */
export function groupOf(reminder: Reminder, now = new Date()): ReminderGroup {
  if (reminder.done) return 'done'
  const due = new Date(dueOf(reminder))
  if (due.getTime() < now.getTime()) return 'overdue'
  return due.toDateString() === now.toDateString() ? 'today' : 'later'
}

/**
 * «каждый месяц», «каждые 2 месяца», «каждые 5 месяцев»: Russian needs the
 * determiner to agree with the unit, so every unit carries the whole phrase
 * instead of «каждые» glued to a bare noun.
 */
export function repeatLabel(repeat: ReminderRepeat): string {
  const { t } = i18n.global
  if (repeat.every <= 1) return t(`reminder.repeatEvery.${repeat.unit}`)
  return t(`reminder.repeatEveryN.${repeat.unit}`, { count: repeat.every })
}

const GROUPS: ReminderGroup[] = ['overdue', 'today', 'later', 'done']

/** The visible reminders (an automatic one the user muted stays hidden), by time, under their headings. */
export function groupReminders(reminders: Reminder[], now = new Date()) {
  const visible = reminders
    .filter((reminder) => !(reminder.source && reminder.muted))
    .sort((left, right) => Number(left.done) - Number(right.done) || dueOf(left).localeCompare(dueOf(right)))
  return GROUPS.map((key) => ({ key, items: visible.filter((reminder) => groupOf(reminder, now) === key) })).filter(
    (group) => group.items.length,
  )
}

/** What a reminder is about, short: «ЖКХ», «авто»; a hand-made one is «моё». */
export const reminderTag = (reminder: Reminder) =>
  i18n.global.t(`reminder.tag.${reminder.source ? reminder.source.kind : 'mine'}`)

/** «сегодня, 10:00», «завтра, 10:00», further off just the day: «14 декабря». */
export function reminderWhen(reminder: Reminder, now = new Date()): string {
  const due = new Date(dueOf(reminder))
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const time = dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: TIME_CYCLE }).format(due)
  if (due.toDateString() === now.toDateString()) return i18n.global.t('reminder.soon.today', { time })
  if (due.toDateString() === tomorrow.toDateString()) return i18n.global.t('reminder.soon.tomorrow', { time })
  return formatDayMonth(dueOf(reminder))
}

/** The kinds of automatic reminders the board «Сами из данных» switches, in its order. */
export const AUTO_KINDS = ['loan', 'deposit', 'loyalty', 'debt', 'goal'] as const satisfies readonly NoticeCategory[]
export type AutoKind = (typeof AUTO_KINDS)[number]

/** One category's switches with another value of `auto_reminders`; the rest of the list stays. */
export function withAuto(settings: NotificationSettings, cfg: NoticeCategoryCfg, on: boolean): NotificationSettings {
  const others = settings.categories.filter((entry) => entry.category !== cfg.category)
  return { ...settings, categories: [...others, { ...cfg, auto_reminders: on }] }
}

/** Days ahead by default, as `NoticeCategory::default_lead_days` in the core. */
const DEFAULT_LEAD: Record<AutoKind, number> = { loan: 1, deposit: 7, loyalty: 7, debt: 1, goal: 14 }

/** A category's switches, its defaults when the list has none (as `NotificationSettings::category`). */
export const categoryCfg = (settings: NotificationSettings, category: AutoKind): NoticeCategoryCfg =>
  settings.categories.find((entry) => entry.category === category) ?? {
    category,
    enabled: true,
    lead_days: DEFAULT_LEAD[category],
    auto_reminders: true,
  }
