<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import type { ReconcileWay } from '../../lib/reconcile'

const props = defineProps<{ income: boolean; splittable: boolean }>()
const model = defineModel<ReconcileWay>({ required: true })
const { t } = useI18n()

const ways = computed(() => [
  { value: 'record' as const, title: t(props.income ? 'reconcile.recordIncome' : 'reconcile.recordSpend'), hint: '' },
  { value: 'adjust' as const, title: t('reconcile.adjust'), hint: t('reconcile.adjustHint') },
  {
    value: 'split' as const,
    title: t('reconcile.split'),
    hint: t('reconcile.splitHint'),
    disabled: !props.splittable,
    reason: t('reconcile.splitShortfallOnly'),
  },
])

function pick(value: string | null) {
  if (value === 'record' || value === 'adjust' || value === 'split') model.value = value
}
</script>

<template>
  <ChoiceCards :model-value="model" stacked :label="t('reconcile.title')" @update:model-value="pick">
    <ChoiceCard
      v-for="way in ways"
      :id="`reconcile-way-${way.value}`"
      :key="way.value"
      :value="way.value"
      variant="option"
      :title="way.title"
      :description="way.hint || undefined"
      :disabled="way.disabled"
      :disabled-reason="way.reason"
    />
  </ChoiceCards>
</template>
