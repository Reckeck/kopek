<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatMonthKey, numberFormat } from '@/shared/lib/format'

import { whereIncomeTo, whereLineTo } from '../../lib/where-links'
import type { WhereScreen } from '../../model/use-where-view'

/**
 * The month's summary of «Куда делись» (board 450765): what came in, what was spent against the limits — own transfers
 * are not spending — and the bar of where the income went: spending, «себе», debts and losses, what stayed.
 */
const props = defineProps<{ screen: WhereScreen }>()
const { t } = useI18n()

const SEGMENT = { spending: 'bg-chart-actual', moved: 'bg-chart-accent', other: 'bg-chart-property', left: 'bg-chart-income' } as const
const view = computed(() => props.screen.view.value)
const currency = computed(() => props.screen.currency.value)
const monthName = computed(() => {
  const name = formatMonthKey(props.screen.month.value, { month: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
})
/** The income and the spending lead to their operations (LINKS-AUDIT, Budget). */
const LINK = 'rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
const plain = (value: number) => numberFormat({ maximumFractionDigits: 0 }).format(value)
</script>

<template>
  <section class="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-5" data-tour="where-summary" data-where-hero>
    <div class="grid min-w-0 gap-0.5">
      <p class="truncate text-sm text-muted-foreground">
        {{ monthName }} ·
        <RouterLink :to="whereIncomeTo(props.screen.month.value)" :class="LINK" data-where-income>
          {{ t('budgetWhere.came') }} <Money :amount="view?.income ?? 0" :currency="currency" :decimals="0" />
        </RouterLink>
      </p>
      <p class="figure truncate">
        <RouterLink :to="whereLineTo('spending', props.screen.month.value)" :class="LINK" data-where-spent>
          <Money :amount="view?.spending ?? 0" :currency="currency" :decimals="0" />
        </RouterLink>
      </p>
      <p class="min-h-5 text-sm text-muted-foreground">
        {{ t('budgetWhere.spent') }}
        <template v-if="props.screen.limits.value">
          {{ t('budgetScreen.of') }} <Money :amount="props.screen.limits.value.limit" :currency="props.screen.limits.value.currency" :decimals="0" />
        </template>
        · {{ t('budgetWhere.notSelf') }}
      </p>
    </div>
    <div class="flex h-2.5 gap-1" aria-hidden="true">
      <span
        v-for="segment in view?.segments ?? []"
        :key="segment.key"
        class="rounded-full"
        :class="SEGMENT[segment.key]"
        :style="{ width: `${segment.share}%` }"
      />
    </div>
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li v-for="segment in view?.segments ?? []" :key="segment.key" class="flex items-center gap-1.5">
        <span class="size-2 rounded-full" :class="SEGMENT[segment.key]" aria-hidden="true" />
        {{ t(`budgetWhere.segment.${segment.key}`) }} <span class="tabular-nums">{{ plain(segment.value) }}</span>
      </li>
    </ul>
  </section>
</template>
