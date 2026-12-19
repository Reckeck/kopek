import { computed, ref } from 'vue'

import { useMoneyByCurrency } from '@/entities/report'

/** A currency's key in the page's selection (`page.selected`): its panel, beside the flow rows' keys. */
export const CURRENCY_KEY_PREFIX = 'currency:'

export const currencyKey = (code: string) => `${CURRENCY_KEY_PREFIX}${code}`

/** The currency a selection key picks, or `null` when it picks something else. */
export const currencyOfKey = (key: string | null) =>
  key?.startsWith(CURRENCY_KEY_PREFIX) ? key.slice(CURRENCY_KEY_PREFIX.length) : null

/** A share of the total (0–1, a string from the backend) as a whole percent; `null` without a rate. */
export const sharePct = (share: string | null) => (share === null ? null : Math.round(Number(share) * 100))

/**
 * «По валютам» (Q7) for the month page: the switch «Повседневные / Все» and the report it reads; the list and the
 * currency's panel share it, so the panel shows the same accounts as the row it opened from.
 */
export function useCurrencyBlock() {
  const everydayOnly = ref(false)
  const query = useMoneyByCurrency(everydayOnly)
  const data = computed(() => query.data.value ?? null)
  const rowOf = (code: string | null) => (code ? (data.value?.rows.find((row) => row.currency === code) ?? null) : null)
  return { everydayOnly, data, rowOf }
}

export type CurrencyBlock = ReturnType<typeof useCurrencyBlock>
