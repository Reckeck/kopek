/**
 * The views of «Уведомления» (soon-notices B), as `?view=`: the journal of what the app said (the default, no `view`),
 * the reminders, the price alerts (the advanced level's) and what to notify about.
 */
export const NOTICE_VIEWS = ['journal', 'reminders', 'alerts', 'settings'] as const
export type NoticeView = (typeof NOTICE_VIEWS)[number]

/** The views a level shows: the price alerts wait for the advanced one. */
export const shownViews = (advanced: boolean): NoticeView[] =>
  NOTICE_VIEWS.filter((view) => advanced || view !== 'alerts')

/** The view an address names, among the shown ones; anything else is the journal. */
export function noticeViewOf(value: unknown, shown: readonly NoticeView[]): NoticeView {
  return shown.find((view) => view === value) ?? 'journal'
}

/** The query of a view: the journal is the page without `view`. */
export const viewQuery = (view: NoticeView) => (view === 'journal' ? {} : { view })
