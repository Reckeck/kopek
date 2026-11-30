import { parseError } from '@/shared/api/ipc'

import { distributionErrorKey } from './period-errors'

/** The core's period and spread refusals (`INVALID_INPUT`, `crates/money/src/validate.rs`) by their text. */
const PERIOD_REFUSALS: [RegExp, string][] = [
  [/must look like YYYY-MM-DD/, 'period.error.badDate'],
  [/must not end before it starts/, 'period.error.endBeforeStart'],
  [/does not match its kind/, 'period.error.notNormal'],
  [/only an income or an expense has a period/, 'period.error.kind'],
  [/spread|share/, 'period.error.spread'],
]

/**
 * The field message key of a save the core refused for the period or the distribution (a stable `distribution.error.*`
 * code, or a period refusal of `INVALID_INPUT`), or `null` when the refusal is about something else.
 */
export function periodRefusalKey(error: unknown): string | null {
  if (!error) return null
  const { code, message } = parseError(error)
  const distribution = distributionErrorKey(code)
  if (distribution) return distribution
  if (code !== 'INVALID_INPUT') return null
  return PERIOD_REFUSALS.find(([pattern]) => pattern.test(message))?.[1] ?? null
}
