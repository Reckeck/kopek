<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type MonthRange, currentMonth, rangeDays } from '@/shared/lib/period'
import { MonthGrid } from '@/shared/ui/month-grid'

/**
 * The period's months on the shared month grid (range mode: a click, Shift + click or a second tap, a drag), then the
 * hint and the period's first and last day. Months after the running one are off.
 */
const props = defineProps<{ touch?: boolean }>()
const range = defineModel<MonthRange>({ required: true })

const { t } = useI18n()
const days = computed(() => rangeDays(range.value))
const dayText = (iso: string) => iso.split('-').reverse().join('.')
</script>

<template>
  <div class="grid gap-3">
    <MonthGrid v-model:range="range" :max="currentMonth()" :touch="props.touch" />
    <span v-if="!props.touch" class="text-xs text-muted-foreground">{{ t('period.hint') }}</span>
    <div class="flex items-center gap-2 text-sm">
      <span v-if="!props.touch" class="text-muted-foreground">{{ t('period.from') }}</span>
      <span class="flex h-8 flex-1 items-center rounded-md border border-input px-3 tabular-nums" data-period-from>
        {{ props.touch ? `${t('period.from')} ${dayText(days.first)}` : dayText(days.first) }}
      </span>
      <span v-if="!props.touch" class="text-muted-foreground">{{ t('period.to') }}</span>
      <span class="flex h-8 flex-1 items-center rounded-md border border-input px-3 tabular-nums" data-period-to>
        {{ props.touch ? `${t('period.to')} ${dayText(days.last)}` : dayText(days.last) }}
      </span>
    </div>
  </div>
</template>
