/**
 * Stable error codes of the period and distribution commands (spec redesign-b, Interfaces) and the field messages they
 * map to. Any other code falls back to the generic error text.
 */
export const DISTRIBUTION_ERROR_CODES = [
  'DISTRIBUTION_OVER_ALLOCATED',
  'DISTRIBUTION_ALREADY_DISTRIBUTED',
  'DISTRIBUTION_SUM_MISMATCH',
  'DISTRIBUTION_REMAINDER_COUNT',
  'DISTRIBUTION_PART_NOT_POSITIVE',
  'DISTRIBUTION_BAD_TARGET',
  'DISTRIBUTION_NOT_INCOME',
  'DISTRIBUTION_WITH_PARTS',
  'LINKED_TO_INCOME',
  'INCOME_REF_RESERVED',
  'INSUFFICIENT_FUNDS',
] as const
export type DistributionErrorCode = (typeof DISTRIBUTION_ERROR_CODES)[number]

/** The checks of a period the UI makes before save, each a message under `period.error.*`. */
export const PERIOD_PROBLEMS = ['badDate', 'endBeforeStart', 'tooLong', 'notNormal'] as const

/** `DISTRIBUTION_OVER_ALLOCATED` → `distribution.error.overAllocated`. */
function camel(code: string): string {
  const words = code
    .replace(/^DISTRIBUTION_/, '')
    .toLowerCase()
    .split('_')
  return words.map((word, index) => (index ? word[0].toUpperCase() + word.slice(1) : word)).join('')
}

/** The message key of a distribution refusal, or `null` for a code without its own message. */
export function distributionErrorKey(code: string | null | undefined): string | null {
  return DISTRIBUTION_ERROR_CODES.includes(code as DistributionErrorCode)
    ? `distribution.error.${camel(code as string)}`
    : null
}
