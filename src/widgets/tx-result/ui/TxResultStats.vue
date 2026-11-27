<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, numberFormat, pluralForm } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import type { ResultStats } from '../lib/result-stats'

/**
 * «Выборка» beside a computer's result (board 409535): how many, the sum, the mean, the largest with its
 * day, the most frequent place. What follows the card (`default` slot) is the page's: «Сохранить как отчёт».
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
  <div class="grid gap-6" data-tx-result-stats>
    <Card flush class="px-4 pt-4 pb-2">
      <h2 class="pb-2 text-base font-medium">{{ t('txResult.stats.title') }}</h2>
      <dl class="grid grid-cols-[auto_minmax(0,1fr)] text-sm [&>*]:border-b [&>*]:border-border [&>*]:py-3 [&>*:nth-last-child(-n+2)]:border-b-0">
        <dt class="text-muted-foreground">{{ t('txResult.stats.count') }}</dt>
        <dd class="text-right font-medium tabular-nums">{{ numberFormat().format(props.stats.count) }}</dd>
        <dt class="text-muted-foreground">{{ t('txResult.stats.sum') }}</dt>
        <dd class="text-right font-medium tabular-nums"><Money :amount="Math.abs(props.stats.sum)" :currency="props.currency" :decimals="0" /></dd>
        <dt class="text-muted-foreground">{{ t('txResult.stats.average') }}</dt>
        <dd class="text-right font-medium tabular-nums"><Money :amount="Math.abs(props.stats.perOp)" :currency="props.currency" :decimals="0" /></dd>
        <template v-if="props.stats.largest">
          <dt class="text-muted-foreground">{{ t('txResult.stats.largest') }}</dt>
          <dd class="truncate text-right font-medium tabular-nums">
            <Money :amount="Math.abs(props.stats.largest.value)" :currency="props.currency" :decimals="0" /> · {{ formatDayMonth(props.stats.largest.date) }}
          </dd>
        </template>
        <template v-if="props.stats.frequent">
          <dt class="text-muted-foreground">{{ t('txResult.stats.frequent') }}</dt>
          <dd class="truncate ps-3 text-right font-medium">{{ props.stats.frequent.label }} · {{ times }}</dd>
        </template>
      </dl>
    </Card>
    <slot />
  </div>
</template>
