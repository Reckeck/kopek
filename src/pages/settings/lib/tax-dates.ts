/** A tax date of `year` (ADR 07, `TaxDate::in_year`): `YYYY-MM-DD`, in the next year when the date says so. */
export function taxDateIso(date: TaxDate, year: number): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.next_year ? year + 1 : year}-${pad(date.month)}-${pad(date.day)}`
}

/** The УСН advance days of `year`: the given day of the month after each of the first three quarters. */
export function advanceDates(day: number, year: number): string[] {
  return [4, 7, 10].map((month) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
}
