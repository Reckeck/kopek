<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, numberFormat, pluralForm } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import type { ResultStats } from '../lib/result-stats'

/**
 * «Выборка» of a computer's result (board 409535; one row under the chart since the one-column layout, owner 27.11):
 * how many, the sum, the mean, the largest with its day, the most frequent place. The `default` slot is the page's
 * action at the card's head: «Сохранить как отчёт».
 */
const props = defineProps<{ stats: ResultStats; currency?: string }>()
defineSlots<{ default?(): unknown }>()
const { t, locale } = useI18n()

const times = computed(() => {
  const count = props.stats.frequent?.count ?? 0
  return t(`txResult.stats.times.${pluralForm(count, locale.value)}`, { count })
})
</script>

<template>
  <!-- One row of figures in the reading column (owner, 27.11; Q26), the page's action at the head's end. -->
  <Card flush class="px-4 pt-3 pb-4" data-tx-result-stats>
    <div class="flex min-h-11 items-center justify-between gap-3">
      <h2 class="text-base font-medium">{{ t('txResult.stats.title') }}</h2>
      <slot />
    </div>
    <dl class="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-x-6 gap-y-3 pt-2 text-sm">
      <div class="grid min-w-0 gap-0.5">
        <dt class="truncate text-muted-foreground">{{ t('txResult.stats.count') }}</dt>
        <dd class="font-medium tabular-nums">{{ numberFormat().format(props.stats.count) }}</dd>
      </div>
      <div class="grid min-w-0 gap-0.5">
        <dt class="truncate text-muted-foreground">{{ t('txResult.stats.sum') }}</dt>
        <dd class="font-medium tabular-nums"><Money :amount="Math.abs(props.stats.sum)" :currency="props.currency" :decimals="0" /></dd>
      </div>
      <div class="grid min-w-0 gap-0.5">
        <dt class="truncate text-muted-foreground">{{ t('txResult.stats.average') }}</dt>
        <dd class="font-medium tabular-nums"><Money :amount="Math.abs(props.stats.perOp)" :currency="props.currency" :decimals="0" /></dd>
      </div>
      <div v-if="props.stats.largest" class="grid min-w-0 gap-0.5">
        <dt class="truncate text-muted-foreground">{{ t('txResult.stats.largest') }}</dt>
        <dd class="truncate font-medium tabular-nums">
          <Money :amount="Math.abs(props.stats.largest.value)" :currency="props.currency" :decimals="0" /> · {{ formatDayMonth(props.stats.largest.date) }}
        </dd>
      </div>
      <div v-if="props.stats.frequent" class="grid min-w-0 gap-0.5">
        <dt class="truncate text-muted-foreground">{{ t('txResult.stats.frequent') }}</dt>
        <dd class="truncate font-medium">{{ props.stats.frequent.label }} · {{ times }}</dd>
      </div>
    </dl>
  </Card>
</template>
