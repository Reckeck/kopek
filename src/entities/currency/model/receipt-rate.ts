import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatPct, formatQuantity } from '@/shared/lib/format'
import { receiptCostInPaid, receiptEffectiveRate, receiptSpread } from '@/shared/lib/receipt'
import { decimalCmp } from '@/shared/lib/decimal'

import { useMarketRate } from './market-rate'

/** A payment with its receipt: what left the account and what the receipt says (receipt-tax-cashback M1). */
export interface ReceiptRateInput {
  /** The paid amount. */
  paid: string
  /** The paid asset's symbol. */
  symbol: string
  receiptAmount: string
  receiptCurrency: string
  /** The operation's moment (RFC 3339 or a local `YYYY-MM-DDTHH:mm`). */
  at: string
}

const RATE_PLACES = 4
const SPREAD_DECIMALS = 1

/**
 * The card's effective rate against the market rate of that day (D4): computed, never stored. Without a market
 * rate only the effective one is known (no spread, no guess). `text` is the one line both the form and the
 * operation card show: `1 USDT = 33,3333 THB · карта дороже рынка на 2,0 %`.
 */
export function useReceiptRate(input: MaybeRefOrGetter<ReceiptRateInput | null>) {
  const { t } = useI18n()
  const value = () => toValue(input)
  const market = useMarketRate(
    () => value()?.receiptCurrency.toLowerCase() ?? '',
    () => value()?.symbol.toLowerCase() ?? '',
    () => value()?.at ?? '',
  )
  return computed(() => {
    const data = value()
    const effective = data ? receiptEffectiveRate(data.paid, data.receiptAmount) : null
    if (!data || !effective) return null
    const spread = receiptSpread(effective, market.value)
    const cost = receiptCostInPaid(data.paid, data.receiptAmount, market.value)
    const head = `1 ${data.symbol.toUpperCase()} = ${formatQuantity(effective, RATE_PLACES)} ${data.receiptCurrency.toUpperCase()}`
    const sign = spread === null ? 0 : decimalCmp(spread, '0')
    const verdict =
      spread === null || sign === 0 || sign === null
        ? spread === null
          ? ''
          : t('receipt.atMarket')
        : t(sign === 1 ? 'receipt.dearer' : 'receipt.cheaper', {
            percent: formatPct(spread.replace('-', ''), { decimals: SPREAD_DECIMALS }),
          })
    return { effective, market: market.value, spread, cost, text: [head, verdict].filter(Boolean).join(' · ') }
  })
}
