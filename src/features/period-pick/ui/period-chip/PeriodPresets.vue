<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { periodLabel, samePeriod, useRulePresets } from '@/entities/operation-period'
import { Button } from '@/shared/ui/button'

/**
 * The five ready rules of the period picker («за прошлый месяц» … «за следующий»), each with the days it gives on the
 * money date as the core resolves them (`resolve_period_rule`); a tap picks that period.
 */
const props = defineProps<{ moneyDate: string; current: OpPeriod | null }>()
const emit = defineEmits<{ pick: [period: OpPeriod] }>()
const { t } = useI18n()
const presets = useRulePresets(() => props.moneyDate)
</script>

<template>
  <div class="grid gap-1" data-period-presets>
    <span class="px-1 text-xs text-muted-foreground">{{ t('period.picker.presets') }}</span>
    <Button
      v-for="preset in presets.data.value ?? []"
      :key="preset.rule"
      type="button"
      variant="ghost"
      size="sm"
      class="justify-between gap-3 px-2 text-sm font-normal"
      :aria-pressed="samePeriod(preset.period, props.current)"
      :data-period-preset="preset.rule"
      @click="emit('pick', preset.period)"
    >
      <span class="truncate">{{ t(`period.rule.${preset.rule}`) }}</span>
      <span class="shrink-0 text-muted-foreground">{{ periodLabel(preset.period, t, props.moneyDate) }}</span>
    </Button>
  </div>
</template>
