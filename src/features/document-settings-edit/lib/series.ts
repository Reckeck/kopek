/** Numbering of documents (T148, v35-q10, v36-q1): the shipped masks, the user's changes, a sample number. */

/** `DocumentSeries::shipped`: EU / International number `INV-2026-0015`, the rest `2026-015`. */
export function shippedSeries(id: string): DocumentSeries {
  const english = id === 'eu' || id === 'int' || id === 'us'
  return {
    id,
    invoice_mask: english ? 'INV-{YYYY}-{NNNN}' : '{YYYY}-{NNN}',
    act_mask: english ? 'ACT-{YYYY}-{NNNN}' : '{YYYY}-{NNN}',
    contract_mask: english ? 'C-{YYYY}-{NNNN}' : '{YYYY}-{NNN}',
    own_counter: false,
  }
}

/** The series in use: the user's if saved, else the shipped one. */
export const seriesOf = (settings: DocumentSettings | undefined, id: string): DocumentSeries =>
  settings?.series.find((entry) => entry.id === id) ?? shippedSeries(id)

/** `format_number`: `{YYYY}` is the year, `{N…}` the sequence padded to as many digits as there are `N`. */
export function formatNumber(mask: string, year: number, seq: number): string {
  return mask
    .replaceAll('{YYYY}', String(year))
    .replace(/\{(N+)\}/g, (_whole, digits: string) => String(seq).padStart(digits.length, '0'))
}

/** The core refuses a mask without the sequence; the form says it under the field first. */
export const maskError = (mask: string): string | null => (/\{N+\}/.test(mask) ? null : 'documentSettings.maskNeedsN')

/** The settings with one series put in (or replaced); a series equal to the shipped one is dropped. */
export function withSeries(settings: DocumentSettings, series: DocumentSeries): DocumentSettings {
  const rest = settings.series.filter((entry) => entry.id !== series.id)
  const shipped = JSON.stringify(shippedSeries(series.id)) === JSON.stringify(series)
  return { ...settings, series: shipped ? rest : [...rest, series] }
}
