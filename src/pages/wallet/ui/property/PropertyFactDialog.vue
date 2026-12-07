<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { emptyPropertyDraft, type PropertyDraft, propertyDraftOf, propertyErrors, propertyInfoOf, propertyKindOf } from '@/entities/store'
import { integerInRange, nonNegativeAmount, useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import type { PropertyFact } from '../../lib/property-fact'
import { propertyUpdateInput, usePropertyUpdate } from '../../model/use-property-edit'

/**
 * The editor of one fact of «Объект» (owner 07.12: a tap on «Адрес» edits the address, not the whole property) — the
 * address, the area, a home's utilities pay day, a car's make with its year, its plate, its КАСКО, and the price with
 * the day of a purchase that has no operation. The rest of the property is saved as it was.
 */
const props = defineProps<{ store: Store; fact: PropertyFact }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()
const update = usePropertyUpdate()

const draft = ref<PropertyDraft>(emptyPropertyDraft(settings.baseCurrency))
watch(open, (now) => {
  if (now) draft.value = propertyDraftOf(props.store.property, settings.baseCurrency)
})
const form = useFormValidation(() => propertyErrors(draft.value, { amount: nonNegativeAmount, whole: integerInRange }), { resetOn: open })
const land = computed(() => propertyKindOf(draft.value.category) === 'land')
const TITLES: Record<PropertyFact, string> = {
  address: 'property.address',
  area: 'property.area',
  payDay: 'utilities.payDay',
  model: 'car.model',
  plate: 'car.plate',
  kasko: 'car.kaskoUntil',
  purchase: 'propertyCard.purchase',
}
const title = computed(() => (props.fact === 'area' && land.value ? t('property.areaSotki') : t(TITLES[props.fact])))
const payDay = computed({
  get: () => (draft.value.payDay ? Number(draft.value.payDay) : null),
  set: (day: number | null) => {
    draft.value.payDay = day === null ? '' : String(day)
  },
})
function save() {
  const property = propertyInfoOf(draft.value, props.store.property)
  update.mutate(propertyUpdateInput(props.store, property), { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="property-fact"
    form-id="property-fact"
    size="sm"
    :title="title"
    :pending="update.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <div class="grid gap-3" :data-property-fact="props.fact">
      <FormField v-if="props.fact === 'address'" for="property-fact-address" :label="title">
        <Input id="property-fact-address" v-model="draft.address" autocomplete="off" :placeholder="t('propertyForm.addressPlaceholder')" />
      </FormField>
      <FormField v-else-if="props.fact === 'area'" for="property-fact-area" :label="title" :error="form.error('area')">
        <Input id="property-fact-area" v-model="draft.area" inputmode="decimal" autocomplete="off" />
      </FormField>
      <FormField v-else-if="props.fact === 'payDay'" for="property-fact-pay-day" :label="title" :error="form.error('payDay')">
        <DayOfMonthPicker id="property-fact-pay-day" v-model="payDay" field :title="title" :invalid="Boolean(form.error('payDay'))" />
      </FormField>
      <template v-else-if="props.fact === 'model'">
        <FormField for="property-fact-model" :label="title">
          <Input id="property-fact-model" v-model="draft.model" autocomplete="off" :placeholder="t('car.modelHint')" />
        </FormField>
        <FormField for="property-fact-year" :label="t('car.year')" :error="form.error('year')">
          <Input id="property-fact-year" v-model="draft.year" inputmode="numeric" autocomplete="off" />
        </FormField>
      </template>
      <FormField v-else-if="props.fact === 'plate'" for="property-fact-plate" :label="title">
        <Input id="property-fact-plate" v-model="draft.plate" autocomplete="off" />
      </FormField>
      <FormField v-else-if="props.fact === 'kasko'" for="property-fact-kasko" :label="title">
        <DateTimePicker id="property-fact-kasko" v-model="draft.kaskoUntil" />
      </FormField>
      <template v-else>
        <FormField for="property-fact-price" :label="t('propertyForm.purchasePrice')" :error="form.error('purchasePrice')">
          <MoneyInput
            id="property-fact-price"
            v-model:amount="draft.purchasePrice"
            v-model:currency="draft.currency"
            placeholder="0"
            :calculator="false"
            :kinds="['fiat']"
            :invalid="Boolean(form.error('purchasePrice'))"
          />
        </FormField>
        <FormField for="property-fact-purchased-at" :label="t('propertyForm.purchasedAt')">
          <DateTimePicker id="property-fact-purchased-at" v-model="draft.purchasedAt" />
        </FormField>
      </template>
    </div>
  </FormDialog>
</template>
