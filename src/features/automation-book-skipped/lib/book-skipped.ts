/**
 * «Записать» on a skipped run of a repeat (Q123): the core marks a journal row `book: 'available'` when its planned day
 * is free, `'day_taken'` when that day already has a live operation of the repeat (booked some other way).
 */

/** The row offers «Записать». */
export const canBook = (entry: JournalEntry) => entry.book === 'available'

/** The amount a repeat whose amount differs starts from: the row's sum without its sign, else empty. */
export const startAmount = (entry: JournalEntry | null) =>
  entry?.money.amount ? String(entry.money.amount).replace(/^-/, '') : ''

/** The operations the booking made, for «Открыть операцию». */
export const bookedTxIds = (reports: RunReport[]) => reports.flatMap((report) => report.run.created)

/** The ids of the runs made, for the undo. */
export const bookedRunIds = (reports: RunReport[]) => reports.map((report) => report.run.id)
