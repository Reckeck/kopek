/**
 * Planned and in-transit money on Home (boards «Home — did money arrive», «Home — transit overdue», «Home — in
 * transit»; BQ7): an open item whose window has opened asks «Пришли?», one past its latest date is overdue; both wait
 * in «Нужно сделать». An item due within the week is a row of «Ближайшие 7 дней».
 */
const OPEN: readonly ExpectedState[] = ['planned', 'in_transit']

/** The items to answer today: the window opened (`earliest ≤ today`), still open; overdue first. */
export function expectedTodos(views: readonly ExpectedView[], today: string): ExpectedView[] {
  return views
    .filter((view) => OPEN.includes(view.state) && view.earliest <= today)
    .sort((left, right) => Number(right.overdue) - Number(left.overdue) || left.latest.localeCompare(right.latest))
}

/** The open items not yet due whose window starts within `[today, last]`: rows of «Ближайшие 7 дней». */
export function expectedThisWeek(views: readonly ExpectedView[], today: string, last: string): ExpectedView[] {
  return views
    .filter((view) => OPEN.includes(view.state) && view.earliest > today && view.earliest <= last)
    .sort((left, right) => left.earliest.localeCompare(right.earliest))
}
