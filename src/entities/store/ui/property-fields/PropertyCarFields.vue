<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import type { PropertyDraft, PropertyField } from '../../lib/property-draft'

/**
 * A car's fields (`CarInfo`): make and model, year, plate and mileage first; the papers (ОСАГО, КАСКО) and the
 * service — its next date and mileage, its intervals — folded under «Полисы и ТО» until one of them has a value.
 * With `papersElsewhere` the fold is «ТО» alone: ОСАГО and КАСКО are edited on the car's page (owner 07.12, one place).
 */
const props = defineProps<{ idPrefix: string; error: (field: PropertyField) => string | undefined; papersElsewhere?: boolean }>()
const draft = defineModel<PropertyDraft>({ required: true })
const { t } = useI18n()
const id = (name: string) => `${props.idPrefix}-${name}`
const papersSet = () =>
  [draft.value.osagoUntil, draft.value.kaskoUntil, draft.value.serviceDueAt, draft.value.serviceDueKm, draft.value.intervalMonths, draft.value.intervalKm].some(
    (value) => value.trim() !== '',
  )
const papersError = () => ['serviceDueKm', 'intervalMonths', 'intervalKm'].some((field) => props.error(field as PropertyField))
</script>

<template>
  <FormField :for="id('model')" :label="t('car.model')">
    <Input :id="id('model')" v-model="draft.model" autocomplete="off" :placeholder="t('car.modelHint')" data-property-car-model />
  </FormField>
  <div class="grid grid-cols-2 gap-3">
    <FormField :for="id('year')" :label="t('car.year')" :error="props.error('year')">
      <Input :id="id('year')" v-model="draft.year" inputmode="numeric" autocomplete="off" />
    </FormField>
    <FormField :for="id('plate')" :label="t('car.plate')">
      <Input :id="id('plate')" v-model="draft.plate" autocomplete="off" />
    </FormField>
  </div>
  <FormField :for="id('mileage')" :label="t('car.mileage')" :error="props.error('mileage')">
    <Input :id="id('mileage')" v-model="draft.mileage" inputmode="numeric" autocomplete="off" data-property-car-mileage />
  </FormField>
  <AdvancedFields :label="props.papersElsewhere ? t('propertyForm.service') : t('propertyForm.papers')" :default-open="papersSet() || papersError()">
    <div class="grid gap-3">
      <div v-if="!props.papersElsewhere" class="grid grid-cols-2 gap-3">
        <FormField :for="id('osago')" :label="t('car.osagoUntil')">
          <DateTimePicker :id="id('osago')" v-model="draft.osagoUntil" />
        </FormField>
        <FormField :for="id('kasko')" :label="t('car.kaskoUntil')">
          <DateTimePicker :id="id('kasko')" v-model="draft.kaskoUntil" />
        </FormField>
      </div>
      <p class="text-xs text-muted-foreground">{{ t('car.serviceHint') }}</p>
      <div class="grid grid-cols-2 gap-3">
        <FormField :for="id('service-at')" :label="t('car.serviceDueAt')">
          <DateTimePicker :id="id('service-at')" v-model="draft.serviceDueAt" />
        </FormField>
        <FormField :for="id('service-km')" :label="t('car.serviceDueKm')" :error="props.error('serviceDueKm')">
          <Input :id="id('service-km')" v-model="draft.serviceDueKm" inputmode="numeric" autocomplete="off" />
        </FormField>
        <FormField :for="id('interval-months')" :label="t('car.intervalMonths')" :error="props.error('intervalMonths')">
          <Input :id="id('interval-months')" v-model="draft.intervalMonths" inputmode="numeric" autocomplete="off" />
        </FormField>
        <FormField :for="id('interval-km')" :label="t('car.intervalKm')" :error="props.error('intervalKm')">
          <Input :id="id('interval-km')" v-model="draft.intervalKm" inputmode="numeric" autocomplete="off" />
        </FormField>
      </div>
    </div>
  </AdvancedFields>
</template>
