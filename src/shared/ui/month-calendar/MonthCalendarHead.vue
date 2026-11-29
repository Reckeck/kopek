<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { formatMonthKey } from '@/shared/lib/format'
import { shiftMonth } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'
import { MonthPicker } from '@/shared/ui/month-picker'

/**
 * The calendar's head: ‹ «Ноябрь 2026» › — the arrows step a month, the name opens the year's months (`MonthPicker`);
 * the page's own controls (a metric switch) go on the right through the slot.
 */
const props = defineProps<{ title: string; min?: string; max?: string }>()
const month = defineModel<string>({ required: true })
const { t } = useI18n()

const name = computed(() => {
  const text = formatMonthKey(month.value, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')
  return text.charAt(0).toUpperCase() + text.slice(1)
})
const atStart = computed(() => Boolean(props.min && month.value <= props.min))
const atEnd = computed(() => Boolean(props.max && month.value >= props.max))
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2" data-calendar-head>
    <div class="flex min-w-0 items-center gap-1">
      <Button variant="ghost" size="icon-sm" :aria-label="t('monthCalendar.prev')" :disabled="atStart" data-calendar-prev @click="month = shiftMonth(month, -1)">
        <ChevronLeft class="size-4" />
      </Button>
      <MonthPicker v-model="month" :label="name" :title="props.title" :min="props.min" :max="props.max" />
      <Button variant="ghost" size="icon-sm" :aria-label="t('monthCalendar.next')" :disabled="atEnd" data-calendar-next @click="month = shiftMonth(month, 1)">
        <ChevronRight class="size-4" />
      </Button>
    </div>
    <slot />
  </div>
</template>
