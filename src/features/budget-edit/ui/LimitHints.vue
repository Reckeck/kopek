<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { shiftMonth } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'
import { OptionPicker } from '@/shared/ui/option-picker'

import { type CategoryHistory, HISTORY_MONTHS, limitFromHistory } from '../lib/category-history'

/**
 * Under the limit's sum (boards 527781, 993833): «В среднем за 3 месяца — 9 400 ₽ · в ноябре уже 9 800 ₽», then
 * the chips that set the sum from that history («Как в октябре», «Среднее 9 400 ₽») and the period («Каждый месяц»).
 * Without history (loading, or a category that never spent) the line stays blank and the two chips are not offered.
 */
const props = defineProps<{ history: CategoryHistory | null; currency: string; month: string }>()
const period = defineModel<BudgetPeriod>('period', { required: true })
const emit = defineEmits<{ pick: [amount: number] }>()
const { t } = useI18n()

const PERIODS: readonly BudgetPeriod[] = ['month', 'week', 'day']
const periods = computed(() => PERIODS.map((value) => ({ value, label: t(`limitEditor.every.${value}`) })))
const lastMonth = computed(() => limitFromHistory(props.history?.lastMonth ?? 0))
const average = computed(() => limitFromHistory(props.history?.average ?? 0))
const monthName = (key: string, form: 'in' | 'like') => t(`limitEditor.${form}.${Number(key.slice(5, 7))}`)
const previous = computed(() => shiftMonth(props.month, -1))
</script>

<template>
  <div class="grid gap-2">
    <p class="min-h-5 text-center text-sm text-muted-foreground" data-limit-history>
      <template v-if="props.history && (props.history.average > 0 || props.history.thisMonth > 0)">
        {{ t('limitEditor.average', { count: HISTORY_MONTHS }, HISTORY_MONTHS) }}
        <Money :amount="props.history.average" :currency="props.currency" :decimals="0" />
        · {{ monthName(props.month, 'in') }} {{ t('limitEditor.already') }}
        <Money :amount="props.history.thisMonth" :currency="props.currency" :decimals="0" />
      </template>
    </p>
    <div class="flex flex-wrap gap-2">
      <Button v-if="lastMonth > 0" type="button" variant="chip" class="h-9 bg-card px-3 text-sm" data-limit-chip="last" @click="emit('pick', lastMonth)">
        {{ monthName(previous, 'like') }}
      </Button>
      <Button v-if="average > 0" type="button" variant="chip" class="h-9 bg-card px-3 text-sm" data-limit-chip="average" @click="emit('pick', average)">
        {{ t('limitEditor.averageChip') }}<Money :amount="average" :currency="props.currency" :decimals="0" :convert="false" />
      </Button>
      <OptionPicker
        :model-value="period"
        @update:model-value="period = $event as BudgetPeriod"
        variant="chip"
        :icon="Repeat"
        :options="periods"
        :title="t('limitEditor.period')"
        class="text-sm"
        data-limit-chip="period"
      />
    </div>
  </div>
</template>
