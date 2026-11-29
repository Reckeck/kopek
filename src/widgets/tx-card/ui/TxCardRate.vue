<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, useMarketRate } from '@/entities/currency'
import { dealRate, isMarket, rateDeviation, rateInverted, shownRate } from '@/shared/lib/exchange-rate'
import { formatPct } from '@/shared/lib/format'
import { txKind } from '@/shared/lib/transactions'

/**
 * «Курс» of an exchange in its card (Q81): `1 USDT = 93,75 ₽ · свой · +1,5 % к рынку` — the user's own rate when one
 * was set, else the two amounts' one; «рыночный» when it is the market rate of that moment, the deviation otherwise.
 * It reads as the last line of the facts above it (their border, no gap of its own).
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()

const record = computed(() => (txKind(props.tx) === 'convert' && 'convert' in props.tx ? props.tx.convert : null))
const from = computed(() => record.value?.from.asset.symbol ?? '')
const to = computed(() => record.value?.to.asset.symbol ?? '')
const market = useMarketRate(
  () => from.value.toLowerCase(),
  () => to.value.toLowerCase(),
  () => record.value?.meta.timestamp ?? '',
)
const rate = computed(() => {
  const value = record.value
  return value ? (value.rate_override ?? dealRate(value.from.amount, value.to.amount)) : null
})
const inverted = computed(() => rateInverted(rate.value))
const unit = computed(() => (inverted.value ? from.value : to.value))
const quote = computed(() => (inverted.value ? to.value : from.value))
const marker = computed(() => {
  if (!rate.value) return ''
  const own = Boolean(record.value?.rate_override)
  if (!own && isMarket(rate.value, market.value)) return t('opCard.rate.market')
  const deviation = rateDeviation(rate.value, market.value)
  const off = deviation ? t('exchangeRate.offMarket', { percent: formatPct(deviation, { decimals: 1, signed: true }) }) : ''
  return [own ? t('opCard.rate.own') : '', off].filter(Boolean).join(' · ')
})
</script>

<template>
  <dl v-if="rate" class="-mt-4 grid border-t border-border text-sm" data-tx-card-rate>
    <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('opCard.fact.rate') }}</dt>
      <dd class="min-w-0 text-right font-medium">
        <span class="tabular-nums">1 {{ unit }} = </span><Money :amount="shownRate(rate, inverted)" :currency="quote" />
        <span v-if="marker" class="font-normal text-muted-foreground" data-tx-card-rate-marker> · {{ marker }}</span>
      </dd>
    </div>
  </dl>
</template>
