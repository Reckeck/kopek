<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { AssetInput } from '@/entities/asset'
import { MoneyInput } from '@/entities/currency'
import type { AlertFields } from '@/features/price-alert-edit'
import type { FieldError } from '@/shared/lib/form'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'

/** «Следить за ценой» (Q116): the asset, above or below, the level with its currency, once or every time. */
const fields = defineModel<AlertFields>({ required: true })
const props = defineProps<{ conditions: PickerOption[]; errors: { asset: FieldError; price: FieldError } }>()
defineSlots<{ lead?(): unknown }>()
const { t } = useI18n()
const condition = computed({
  get: () => fields.value.condition,
  set: (value: string) => (fields.value.condition = value === 'below' ? 'below' : 'above'),
})
const repeat = computed({
  get: () => (fields.value.once ? 'once' : 'every'),
  set: (value: string) => (fields.value.once = value === 'once'),
})
const repeats = computed<PickerOption[]>(() => [
  { value: 'once', label: t('alert.onceChip') },
  { value: 'every', label: t('alert.everyChip') },
])
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border" data-goal-rows>
    <slot name="lead" />
    <OptionPicker
      v-model="condition"
      variant="row"
      :label="t('automationGoals.watch.when')"
      :title="t('automationGoals.watch.when')"
      :options="props.conditions"
      data-goal-watch-condition
    />
    <OptionPicker v-model="repeat" variant="row" :label="t('alert.repeat')" :title="t('alert.repeat')" :options="repeats" />
  </div>
  <AssetInput v-model="fields.asset" :label="t('alert.asset')" required :error="props.errors.asset ?? undefined" data-goal-watch-asset />
  <FormField for="goal-watch-price" :label="t('alert.level')" required :error="props.errors.price ?? undefined">
    <MoneyInput
      id="goal-watch-price"
      v-model:amount="fields.price"
      v-model:currency="fields.currency"
      size="box"
      :kinds="['fiat', 'crypto']"
      :invalid="Boolean(props.errors.price)"
      :aria-label="t('alert.level')"
    />
  </FormField>
</template>
