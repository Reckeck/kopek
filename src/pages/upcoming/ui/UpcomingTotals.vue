<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { flowOfAmount } from '@/shared/lib/money-flow'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

import { type DayBar, hasBars } from '../lib/upcoming-days'
import UpcomingDayChart from './UpcomingDayChart.vue'

/**
 * The card on top of «Скоро»: «Придёт», «Уйдёт» and «Останется» of the next 30 days in the base currency and, under them,
 * the day chart. On a phone the net figure takes the second row. The chart slot has one height while loading, drawn and
 * absent only for an empty feed.
 */
const props = defineProps<{
  coming: number
  leaving: number
  bars: DayBar[]
  currency: string
  loading: boolean
}>()
const emit = defineEmits<{ pick: [date: string] }>()
const { t } = useI18n()

const left = computed(() => props.coming - props.leaving)
</script>

<template>
  <Card flush class="rounded-xl p-5" data-upcoming-totals data-tour="upcoming-totals">
    <p class="pb-3 text-sm text-muted-foreground">{{ t('upcoming.span') }}</p>
    <div class="grid grid-cols-2 gap-4 md:grid-cols-3">
      <div class="grid min-w-0 gap-1" data-upcoming-coming>
        <span class="text-sm text-muted-foreground">{{ t('upcoming.coming') }}</span>
        <Money :amount="props.coming" :currency="props.currency" signed flow="income" :decimals="0" class="figure" />
      </div>
      <div class="grid min-w-0 gap-1" data-upcoming-leaving>
        <span class="text-sm text-muted-foreground">{{ t('upcoming.leaving') }}</span>
        <Money :amount="-props.leaving" :currency="props.currency" signed :decimals="0" class="figure" />
      </div>
      <div class="col-span-2 grid min-w-0 gap-1 md:col-span-1" data-upcoming-left>
        <span class="text-sm text-muted-foreground">{{ t('upcoming.left') }}</span>
        <Money :amount="left" :currency="props.currency" signed :flow="flowOfAmount(left)" :decimals="0" class="figure" />
      </div>
    </div>
    <div v-if="props.loading" class="mt-4 grid gap-1" aria-hidden="true">
      <Skeleton class="h-16" />
      <div class="h-4" />
      <div class="h-5" />
    </div>
    <UpcomingDayChart v-else-if="hasBars(props.bars)" class="mt-4" :bars="props.bars" :currency="props.currency" @pick="emit('pick', $event)" />
  </Card>
</template>
