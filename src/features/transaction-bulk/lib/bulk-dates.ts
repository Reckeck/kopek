/** «Изменить дату» for picked operations (boards 372710, 1132174): each keeps its own time of day. */

/** The moment `timestamp` moved to the local day `day` (`YYYY-MM-DD`), same local time, as UTC RFC3339. */
export function onDay(timestamp: string, day: string): string {
  const moment = new Date(timestamp)
  const [year, month, date] = day.split('-').map(Number)
  if (Number.isNaN(moment.getTime()) || !year || !month || !date) return timestamp
  moment.setFullYear(year, month - 1, date)
  return moment.toISOString()
}

/** The changes for `set_transaction_dates`: only the operations whose day really changes. */
export function dateChanges(
  picked: readonly { id: string; timestamp: string }[],
  day: string,
): { id: string; timestamp: string }[] {
  return picked
    .map((tx) => ({ id: tx.id, timestamp: onDay(tx.timestamp, day) }))
    .filter((change, index) => change.timestamp !== new Date(picked[index]?.timestamp ?? '').toISOString())
}
