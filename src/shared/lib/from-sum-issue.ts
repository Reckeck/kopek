type T = (key: string, values?: Record<string, unknown>) => string

const ISSUE_KEYS: Partial<Record<FromSumIssue['kind'], string>> = {
  not_metered: 'notMetered',
  zones: 'zones',
  no_previous: 'noPrevious',
  not_increasing: 'notIncreasing',
  above_at_zero: 'aboveAtZero',
  unreachable: 'unreachable',
}

/** Why a reading cannot be counted from the sum, worded for the sheet. */
export function fromSumIssueText(issue: FromSumIssue, t: T, locale: string): string {
  if (issue.kind === 'formula') return locale.startsWith('ru') ? issue.issue.text_ru : issue.issue.text_en
  if (issue.kind === 'reading') return issue.issue
  return t(`utilityMonth.fromSum.issue.${ISSUE_KEYS[issue.kind]}`)
}
