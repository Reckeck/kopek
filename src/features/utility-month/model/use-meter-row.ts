import { computed } from 'vue'

import { itemAt } from '@/shared/lib/utility-rates'

import { type Mismatch, summaryOfMonth, summaryOfOpen } from '../lib/meter-sum'
import type { MeterField } from '../lib/meter-fields'
import type { MonthRowModel } from '../utility-month.types'
import { useMonthMeter } from './use-month-meter'
import { useSumPreview } from './use-sum-preview'

export interface MeterRowInput {
  row: () => MonthRowModel
  period: () => string
  /** The sheet's typed readings by field key. */
  values: () => Record<string, string>
  /** The meter is around a move: nothing is counted from a sum. */
  moved: () => boolean
}

/**
 * What a one-zone meter row of the month sheet knows beyond its inputs: the reading its typed sum would give, the
 * month's meter (a paid month's data), the formula in force and a paid month's mismatch.
 */
export function useMeterRow(input: MeterRowInput) {
  const field = computed<MeterField | null>(() => {
    const [first] = input.row().fields
    return input.row().fields.length === 1 && first && !first.zone && !input.moved() ? first : null
  })
  const item = computed(() => input.row().line.item)
  const rate = computed(() => {
    const { kind } = itemAt(item.value, input.period())
    return 'metered' in kind ? kind.metered : null
  })
  const paid = computed(() => input.row().state === 'paid')
  const typedReading = computed(() => (field.value ? (input.values()[field.value.key] ?? '').trim() : ''))
  const hinted = computed(() => !paid.value && Number(input.row().typedAmount) > 0 && !typedReading.value)

  const preview = useSumPreview({
    itemId: () => item.value.id,
    period: input.period,
    amount: () => input.row().typedAmount ?? '',
    formula: () => input.row().formula.trim() || null,
    enabled: () => hinted.value && field.value !== null,
  })
  const meter = useMonthMeter(
    () => item.value.id,
    input.period,
    () => paid.value && field.value !== null,
  )

  const summary = computed(() => {
    if (paid.value) return summaryOfMonth(meter.value)
    const current = field.value
    if (!current) return summaryOfMonth(undefined)
    const used = input.row().used?.[0] ?? null
    return summaryOfOpen(current, typedReading.value, used, preview.value)
  })
  const own = computed(() => (paid.value ? (meter.value?.operation_formula ?? '') : input.row().formula))
  const inForce = computed(() =>
    paid.value ? (meter.value?.formula_text ?? '') : input.row().formula.trim() || (rate.value?.formula ?? ''),
  )
  const paidMismatch = computed<Mismatch | null>(() => {
    const data = meter.value
    if (!data?.mismatch || data.formula_amount === null) return null
    return {
      paid: data.paid,
      formula: data.formula_amount,
      diff: data.mismatch.amount,
      pct: data.mismatch.pct,
      currency: item.value.currency,
    }
  })
  return { field, rate, paid, hinted, preview, meter, summary, own, inForce, paidMismatch }
}
