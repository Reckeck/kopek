import { computed, type Ref, watch } from 'vue'

import { samePeriod, spansMonths, useSpreadPreview } from '@/entities/operation-period'
import { type QuickFormState, paidAmount } from '@/features/transaction-create'
import { decimalCmp, parseDecimal } from '@/shared/lib/decimal'

/** The asset fields the core takes (`AssetIdent`) from the form's asset. */
export const assetIdent = (asset: AssetRef | null | undefined): AssetIdent | null =>
  asset
    ? {
        symbol: asset.symbol,
        name: asset.name,
        coingecko_id: asset.coingecko_id,
        chain: asset.chain,
        contract: asset.contract,
      }
    : null

/**
 * The spread of the quick form follows its period and amount (B6, P8): a changed period drops it (a new one is spread
 * again), and an even or by-days spread takes the core's shares again when the amount or the currency changes. A foreign payment spreads its charge, the stored amount.
 */
export function useQuickSpread(form: Ref<QuickFormState>, asset: () => AssetRef | null | undefined) {
  watch(
    () => form.value.period,
    (period, before) => {
      if (!samePeriod(period, before) && form.value.spread) form.value.spread = null
    },
  )
  const ident = computed(() => assetIdent(asset()))
  const preview = useSpreadPreview(() => {
    const { spread, period } = form.value
    // What is stored in the operation: a foreign payment's charge, in the account's asset.
    const amount = paidAmount(form.value)
    const positive = decimalCmp(parseDecimal(amount) ?? '0', '0') === 1
    if (!spread || spread.mode === 'manual' || !period || !spansMonths(period) || !positive || !ident.value) return null
    return { amount, asset: ident.value, period, mode: spread.mode }
  })
  watch([preview.data, preview.isPlaceholderData], ([shares, stale]) => {
    const spread = form.value.spread
    if (shares && !stale && spread && spread.mode !== 'manual') form.value.spread = { mode: spread.mode, shares }
  })
  return { ident }
}
