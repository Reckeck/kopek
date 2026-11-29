<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMonthKey, formatQuantity } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'

import { type MeterField, usedOf } from '../lib/meter-fields'
import type { MeterReadingsDialogProps } from '../meter-reading.types'
import { useMeterReadings } from '../model/use-meter-readings'

/**
 * «Показания · за октябрь» (boards 482513, 1029496): one field per meter (per zone of a day/night one), under it what
 * it was, what the month used and what that costs — «больше обычного на 40 %» when far above the usual — and the save
 * that names the bill the readings make.
 */
const props = defineProps<MeterReadingsDialogProps>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const state = useMeterReadings(props, open)
const { fields, values, form, save } = state

const title = computed(() => t('utilitiesScreen.readings.title', { month: formatMonthKey(props.period, { month: 'long' }).toLowerCase() }))
const unitOf = (field: MeterField) => ('metered' in field.item.kind ? field.item.kind.metered.unit : '')
const labelOf = (field: MeterField) => `${field.item.name}${field.zone ? ` · ${field.zone}` : ''}, ${unitOf(field)}`
const quantity = (value: number | string) => formatQuantity(value, 3)
function noteOf(field: MeterField) {
  const used = usedOf(field.previous, values.value[field.key] ?? '')
  const was = field.previous === null ? null : t('utilitiesScreen.readings.was', { value: quantity(field.previous) })
  const delta = used === null ? null : `+${quantity(used)} ${unitOf(field)}`
  return [was, delta].filter(Boolean).join(' · ')
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="utility-readings" :title="title">
    <form id="utility-readings-form" class="grid gap-3" data-utility-readings @submit.prevent="form.submit(save.mutate, $event)">
      <p v-if="state.bill.isSuccess.value && !fields.length" class="text-sm text-muted-foreground">{{ t('utilitiesScreen.readings.none') }}</p>
      <FormField v-for="field in fields" :key="field.key" :for="`reading-${field.key}`" :error="form.error(field.key)">
        <template #label><label :for="`reading-${field.key}`" class="text-xs text-muted-foreground">{{ labelOf(field) }}</label></template>
        <AmountInput :id="`reading-${field.key}`" v-model="values[field.key]" :calculator="false" class="h-12 [&_input]:text-base" :placeholder="field.previous ?? ''" />
        <template #hint>
          <span class="tabular-nums" data-reading-note>
            {{ noteOf(field) }}
            <template v-if="field.last && state.amountOf(field.item.id) !== null">
              = <Money :amount="state.amountOf(field.item.id) ?? 0" :currency="field.item.currency" :decimals="0" />
              <template v-if="state.aboveUsual(field.item.id) !== null">
                · {{ t('utilitiesScreen.readings.aboveUsual', { pct: state.aboveUsual(field.item.id) }) }}
              </template>
            </template>
          </span>
        </template>
      </FormField>
      <Button type="submit" class="mt-1 h-11 w-full text-base" :loading="save.isPending.value" data-utility-readings-save>
        <span>{{ t('utilitiesScreen.readings.save') }} <Money :amount="state.total.value" :currency="state.currency.value" :decimals="0" /></span>
      </Button>
    </form>
  </Dialog>
</template>
