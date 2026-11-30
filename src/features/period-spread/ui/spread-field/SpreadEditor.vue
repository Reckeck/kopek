<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { emptyShares, periodMonths, sharesFitPeriod, useSpreadPreview } from '@/entities/operation-period'
import { Money, MoneyInput } from '@/entities/currency'
import { decimalCmp, parseDecimal } from '@/shared/lib/decimal'
import { formatMonthKey } from '@/shared/lib/format'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

/**
 * «Разнести по месяцам» (boards «Expense — spread over a year», «Spread schedule — Phone»): Поровну / По дням / Вручную
 * and the months of the period. Even and by-days shares are the core's (`preview_spread`, B6: the UI never cuts the
 * amount itself); manual rows are typed, starting from the shares last shown or the core's even ones. What is left to
 * spread and the message are the owner's footer (`SpreadField`), so a long year keeps them in sight.
 */
const props = defineProps<{ amount: string; currency: string; asset: AssetIdent | null; period: OpPeriod; error?: string }>()
const draft = defineModel<Spread>({ required: true })
const { t } = useI18n()
const MODES: SpreadMode[] = ['even', 'by_days', 'manual']

const positive = computed(() => {
  const amount = parseDecimal(props.amount)
  return amount !== null && decimalCmp(amount, '0') === 1
})
/** Manual rows not typed yet start from the core's even shares. */
const blank = computed(() => draft.value.shares.every((share) => !share.amount))
const seeding = computed(() => draft.value.mode !== 'manual' || blank.value)
const preview = useSpreadPreview(() =>
  seeding.value && positive.value && props.asset
    ? {
        amount: props.amount,
        asset: props.asset,
        period: props.period,
        mode: draft.value.mode === 'manual' ? 'even' : draft.value.mode,
      }
    : null,
)
watch(
  [preview.data, preview.isPlaceholderData],
  ([shares, stale]) => {
    if (shares && !stale && seeding.value) draft.value = { ...draft.value, shares: shares.map((share) => ({ ...share })) }
  },
  { immediate: true },
)

const rows = computed(() => (sharesFitPeriod(props.period, draft.value.shares) ? draft.value.shares : emptyShares(props.period)))
const monthName = (month: string) => formatMonthKey(month, { month: 'long', year: 'numeric' })

function pickMode(value: unknown) {
  if (typeof value !== 'string' || !MODES.includes(value as SpreadMode) || value === draft.value.mode) return
  // Manual rows start from the shares on screen (the core's), the others are asked again.
  const shares = value === 'manual' ? rows.value.map((share) => ({ ...share })) : []
  draft.value = { mode: value as SpreadMode, shares }
}
function typeShare(index: number, amount: string) {
  const shares = rows.value.map((share) => ({ ...share }))
  shares[index].amount = amount
  draft.value = { ...draft.value, shares }
}
</script>

<template>
  <div class="grid gap-3" data-spread-editor>
    <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" :model-value="draft.mode" @update:model-value="pickMode">
      <ToggleGroupItem v-for="mode in MODES" :key="mode" :value="mode" class="flex-1" :data-spread-mode="mode">
        {{ t(`spread.mode.${mode}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <p v-if="!positive" class="text-sm text-muted-foreground" data-spread-need-amount>{{ t('spread.needAmount') }}</p>
    <div>
      <div class="grid divide-y divide-border" data-spread-months :data-count="periodMonths(props.period).length">
        <div v-for="(share, index) in rows" :key="share.month" class="flex min-h-11 items-center justify-between gap-3 py-1" :data-spread-month="share.month">
          <span class="min-w-0 truncate text-sm first-letter:uppercase">{{ monthName(share.month) }}</span>
          <MoneyInput
            v-if="draft.mode === 'manual'"
            :id="`spread-share-${index}`"
            class="w-36 shrink-0"
            :amount="share.amount"
            :currency="props.currency"
            fixed
            :calculator="false"
            :invalid="Boolean(props.error)"
            :aria-label="t('spread.share', { month: monthName(share.month) })"
            @update:amount="typeShare(index, $event)"
          />
          <Money v-else-if="share.amount" :amount="share.amount" :currency="props.currency" class="text-sm font-medium" />
        </div>
      </div>
    </div>
  </div>
</template>
