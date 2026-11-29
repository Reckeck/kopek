<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatMonthKey } from '@/shared/lib/format'
import { Label } from '@/shared/ui/label'
import { MonthPicker } from '@/shared/ui/month-picker'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import type { RatesFrom, RatesFromMode } from '../../model/use-rates-from'

/** «С какого месяца применить?» under a changed price (Q93): the next unbooked bill's month, or a month picked here. */
const props = defineProps<{ state: RatesFrom }>()
const { t } = useI18n()
const { mode, picked, fallback } = props.state
const MODES: RatesFromMode[] = ['next', 'pick']
const ROW = 'flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1.5'
</script>

<template>
  <div class="grid border-b border-border py-2" data-rates-from>
    <p class="text-body font-medium">{{ t('utilityRates.question') }}</p>
    <p class="text-sm text-muted-foreground">{{ t('utilityRates.hint') }}</p>
    <RadioGroup v-model="mode" class="grid gap-0" :aria-label="t('utilityRates.question')">
      <Label v-for="entry in MODES" :key="entry" :for="`rates-from-${entry}`" :class="ROW">
        <span class="text-body font-normal">
          {{ entry === 'next' ? t('utilityRates.next', { month: formatMonthKey(fallback) }) : t('utilityRates.pick') }}
        </span>
        <RadioGroupItem :id="`rates-from-${entry}`" :value="entry" class="size-6" />
      </Label>
    </RadioGroup>
    <div v-if="mode === 'pick'" class="flex justify-end">
      <MonthPicker v-model="picked" :label="formatMonthKey(picked)" :title="t('utilityRates.pick')" />
    </div>
  </div>
</template>
