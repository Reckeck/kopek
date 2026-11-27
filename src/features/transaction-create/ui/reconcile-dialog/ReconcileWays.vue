<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import type { ReconcileWay } from '../../lib/reconcile'

/**
 * The ways of board «Сверить баланс»: each a row with its title, what it means under it and the radio on the right.
 * «Разложить по тратам» has no flow behind it yet, so it is shown and cannot be picked.
 */
const props = defineProps<{ income: boolean }>()
const model = defineModel<ReconcileWay>({ required: true })
const { t } = useI18n()

const ways = computed(() => [
  { value: 'record' as const, title: t(props.income ? 'reconcile.recordIncome' : 'reconcile.recordSpend'), hint: '' },
  { value: 'adjust' as const, title: t('reconcile.adjust'), hint: t('reconcile.adjustHint') },
  { value: 'split' as const, title: t('reconcile.split'), hint: t('reconcile.splitHint'), disabled: true },
])
</script>

<template>
  <RadioGroup v-model="model" class="gap-0">
    <Label
      v-for="way in ways"
      :key="way.value"
      :for="`reconcile-way-${way.value}`"
      :class="way.disabled ? 'cursor-default' : 'cursor-pointer'"
      class="flex items-center justify-between gap-3 border-b border-border py-3 font-normal last:border-b-0"
    >
      <span class="grid min-w-0 gap-0.5">
        <span class="text-base font-medium">{{ way.title }}</span>
        <span v-if="way.hint" class="text-sm text-muted-foreground">{{ way.hint }}</span>
      </span>
      <RadioGroupItem :id="`reconcile-way-${way.value}`" :value="way.value" :disabled="way.disabled" class="size-6 disabled:opacity-100" />
    </Label>
  </RadioGroup>
</template>
