<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import type { FieldError } from '@/shared/lib/form'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'
import { FormField } from '@/shared/ui/form-field'

import type { RuleGoalState } from '../model/use-rule-goal'

/** «Следить за остатком» (Q116): the account, below or above, the line in the account's currency. */
const props = defineProps<{ goal: RuleGoalState; conditions: PickerOption[]; errors: { store: FieldError; threshold: FieldError } }>()
defineSlots<{ lead?(): unknown }>()
const { t } = useI18n()
const rule = props.goal.rule
const condition = computed({
  get: () => (rule.value.above ? 'above' : 'below'),
  set: (value: string) => (rule.value.above = value === 'above'),
})
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border" data-goal-rows>
    <slot name="lead" />
    <FormField :error="props.errors.store ?? undefined">
      <StoreNodeSelect
        v-model="rule.store"
        variant="row"
        :row-label="t('automationGoals.watch.account')"
        :nodes="props.goal.nodes.value"
        :placeholder="t('regularPayment.pick')"
        :invalid="Boolean(props.errors.store)"
        data-goal-watch-store
      />
    </FormField>
    <OptionPicker
      v-model="condition"
      variant="row"
      :label="t('automationGoals.watch.when')"
      :title="t('automationGoals.watch.when')"
      :options="props.conditions"
      data-goal-watch-condition
    />
  </div>
  <FormField for="goal-watch-threshold" :label="t('automationGoals.watch.line')" required :error="props.errors.threshold ?? undefined">
    <MoneyInput
      id="goal-watch-threshold"
      v-model:amount="rule.threshold"
      :currency="props.goal.currency.value"
      fixed
      size="box"
      :calculator="false"
      :aria-label="t('automationGoals.watch.line')"
      :invalid="Boolean(props.errors.threshold)"
    />
  </FormField>
</template>
