/** The hour a «remind me in a week» reminder is due, local time. */
export const WEEK_REMINDER_HOUR = 10

/**
 * «Напомнить мне через неделю» (board 1011412): a one-off reminder for the user, seven days from now at the morning
 * hour, so a nudge sent tonight comes back next week in the day, not at midnight.
 */
export function weekReminder(text: string, now = new Date()): ReminderInput {
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, WEEK_REMINDER_HOUR, 0, 0, 0)
  return { text, due_at: due.toISOString(), repeat: null }
}
