import { numberFormat } from '@/shared/lib/format'

/** A contrast ratio as the validator prints it: two decimals, `.` as the separator. */
export const formatRatio = (value: number): string =>
  numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, 'en').format(value)
