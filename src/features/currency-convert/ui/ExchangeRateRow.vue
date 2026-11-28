<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useMarketRate } from '@/entities/currency'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { gotAtRate, rateInverted, shownRate, typedRate } from '@/shared/lib/exchange-rate'
import { currencySymbol, formatPct } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { rateLine, syncRate } from '../lib/rate-sync'

/**
 * «Курс» of an exchange (Q81, owner 29.11: «свой курс, по умолчанию — с рынка»): `1 USDT = [92,40] ₽`, prefilled with
 * the market rate of the operation's moment, then the two amounts' one. Typing a rate makes it the user's own (stored)
 * and recomputes «Получил» from «Отдал»; typing «Получил» drops it again. «Сбросить к рыночному» brings the market
 * rate back. `from` / `to` are the given and got currencies, `places` the got currency's decimals, `at` the moment.
 */
const props = defineProps<{ gave: string; from: string; to: string; at: string; places: number }>()
const rate = defineModel<string>('rate', { default: '' })
const got = defineModel<string>('got', { default: '' })
const { t } = useI18n()

const market = useMarketRate(() => props.from, () => props.to, () => props.at)
const line = computed(() => rateLine({ rate: rate.value, gave: props.gave, got: got.value, market: market.value }))
/** A rate under one reads the other way round; it does not flip while the field is being typed in. */
const focused = ref(false)
const reference = computed(() => market.value ?? (line.value.source === 'own' ? null : line.value.value) ?? rate.value ?? null)
const inverted = ref(false)
watch(reference, (value) => {
  if (!focused.value) inverted.value = rateInverted(value || null)
}, { immediate: true })

const typed = ref<string | null>(null)
const shown = computed(() => (line.value.value ? shownRate(line.value.value, inverted.value).replace('.', decimalMark()) : ''))
const text = computed(() => (focused.value && typed.value !== null ? typed.value : shown.value))
const invalid = computed(() => typed.value !== null && typed.value.trim() !== '' && typedRate(typed.value, inverted.value) === null)
const unit = computed(() => currencySymbol((inverted.value ? props.from : props.to).toUpperCase()))
const quote = computed(() => currencySymbol((inverted.value ? props.to : props.from).toUpperCase()))

function type(value: string | number) {
  typed.value = String(value)
  if (!typed.value.trim()) {
    rate.value = ''
    return
  }
  const stored = typedRate(typed.value, inverted.value)
  if (!stored) return
  got.value = gotAtRate(props.gave, stored, props.places) || got.value
  rate.value = stored
}
function blur() {
  focused.value = false
  typed.value = null
}
function reset() {
  const value = market.value
  rate.value = ''
  if (value) got.value = gotAtRate(props.gave, value, props.places) || got.value
}

const written = ref(got.value)
watch([() => props.gave, got, rate], ([gave, gotNow, rateNow], [gaveBefore, gotBefore, rateBefore]) => {
  const patch = syncRate({ gave: gaveBefore, got: gotBefore, rate: rateBefore }, { gave, got: gotNow, rate: rateNow }, written.value, props.places)
  if (patch.written !== undefined) written.value = patch.written
  if (patch.got !== undefined) got.value = patch.got
  if (patch.rate !== undefined) rate.value = patch.rate
})

const caption = computed(() => {
  const { source, deviation } = line.value
  const off = deviation ? t('exchangeRate.offMarket', { percent: formatPct(deviation, { decimals: 1, signed: true }) }) : ''
  if (source === 'own') return [t('exchangeRate.own'), off].filter(Boolean).join(' · ')
  if (source === 'deal') return [t('exchangeRate.deal'), off].filter(Boolean).join(' · ')
  return t(source === 'market' ? 'exchangeRate.market' : 'exchangeRate.none')
})
</script>

<template>
  <div class="grid gap-0.5" data-exchange-rate>
    <div class="flex min-h-11 items-center gap-2 text-sm">
      <label for="quick-rate" class="shrink-0 text-muted-foreground">{{ t('exchangeRate.label') }}</label>
      <span class="ml-auto shrink-0 tabular-nums" data-rate-unit>1 {{ unit }} =</span>
      <Input
        id="quick-rate"
        :model-value="text"
        inputmode="decimal"
        autocomplete="off"
        class="w-32 text-right tabular-nums"
        :aria-invalid="invalid || undefined"
        :aria-label="t('exchangeRate.label')"
        data-rate-input
        @update:model-value="type"
        @focus="focused = true"
        @blur="blur"
      />
      <span class="shrink-0 tabular-nums" data-rate-quote>{{ quote }}</span>
    </div>
    <div class="flex min-h-8 items-center justify-between gap-2 text-xs text-muted-foreground">
      <span class="min-w-0 truncate" data-rate-source :data-source="line.source">{{ caption }}</span>
      <Button v-if="line.source === 'own' && market" type="button" variant="link" size="sm" class="h-8 shrink-0 px-0" data-rate-reset @click="reset">
        {{ t('exchangeRate.reset') }}
      </Button>
    </div>
  </div>
</template>
