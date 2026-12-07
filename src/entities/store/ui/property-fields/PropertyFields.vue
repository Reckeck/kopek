<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { getPropertyIcon } from '@/shared/lib/store-icons'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { SwitchRow } from '@/shared/ui/switch-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { PROPERTY_KINDS, type PropertyDraft, type PropertyKind, propertyFieldsOf, propertyKindOf } from '../../lib/property-draft'
import type { PropertyFieldsProps } from './property-fields.types'
import PropertyCarFields from './PropertyCarFields.vue'

/**
 * What a property is (owner Q75, 29.11): the kind first — «Жильё», «Машина», «Участок», «Другое» — then the consumer's
 * `name` slot and the fields that fit the kind; all of them may stay blank. A home: the address, then the area and the
 * utilities pay day folded away, and the purchase; a car: make and model, plate, mileage, papers and service; land:
 * the address, area and purchase; the rest: the purchase. The purchase price and the property's currency are one
 * field (owner 07.12): the consumer's `MoneyInput` in the `price` slot (an entity does not import another entity).
 * A purchase recorded as an operation (Q94) is edited there: `purchaseRecorded` puts the consumer's `purchase` slot
 * (a link to the operation) in place of the price and date. A home may be «Аренда» (Q100): then it has no purchase,
 * and the consumer's `rent` slot asks for its rent; with `rentOwnsFacts` that slot also asks the rented home's
 * address, area and currency, so they are not drawn a second time here.
 */
const props = withDefaults(defineProps<PropertyFieldsProps>(), {
  idPrefix: 'property',
  kindLocked: false,
  purchaseRecorded: false,
  rentLocked: false,
  rentOwnsFacts: false,
  papersElsewhere: false,
})
const draft = defineModel<PropertyDraft>({ required: true })
const { t } = useI18n()

const kind = computed(() => propertyKindOf(draft.value.category))
const fields = computed(() => propertyFieldsOf(kind.value, draft.value.rented))
function pick(value: unknown) {
  // A legacy house stays one while it is still a home.
  if (typeof value !== 'string' || value === kind.value) return
  draft.value.category = value as PropertyKind
}
// The draft keeps the day as text; the field picks it from the days 1–31 (owner 04.12: «можно сделать календарём»).
const payDay = computed({
  get: () => (draft.value.payDay ? Number(draft.value.payDay) : null),
  set: (day: number | null) => {
    draft.value.payDay = day === null ? '' : String(day)
  },
})
/** A rented home whose `rent` slot holds the address, area and currency (`rentOwnsFacts`). */
const inRent = computed(() => props.rentOwnsFacts && fields.value.rentable && draft.value.rented)
const id = (name: string) => `${props.idPrefix}-${name}`
const areaLabel = computed(() => (kind.value === 'land' ? t('property.areaSotki') : t('property.area')))
</script>

<template>
  <div class="grid gap-3" data-property-fields>
    <div v-if="!props.kindLocked" class="grid gap-1.5">
      <Label :for="id('kind')">{{ t('propertyCategory.title') }}</Label>
      <ToggleGroup
        :id="id('kind')"
        type="single"
        variant="outline"
        class="grid w-full grid-cols-4"
        :model-value="kind"
        @update:model-value="pick"
      >
        <ToggleGroupItem
          v-for="entry in PROPERTY_KINDS"
          :key="entry"
          :value="entry"
          class="h-16 min-w-0 flex-col gap-1 px-1 text-xs"
          :data-property-kind="entry"
        >
          <component :is="getPropertyIcon(entry)" class="size-5" />
          <span class="max-w-full truncate">{{ t(`propertyCategory.${entry}`) }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
    <slot name="name" :kind="kind" />
    <SwitchRow
      v-if="fields.rentable"
      :id="id('rented')"
      v-model="draft.rented"
      :label="t('propertyRent.toggle')"
      :info="t('propertyRent.info')"
      :hint="props.rentLocked ? t('propertyRent.locked') : undefined"
      :disabled="props.rentLocked"
      data-property-rented
    />
    <slot v-if="fields.rentable && draft.rented" name="rent" />
    <PropertyCarFields v-if="fields.car" v-model="draft" :id-prefix="props.idPrefix" :error="props.error" :papers-elsewhere="props.papersElsewhere" />
    <FormField v-if="fields.address && !inRent" :for="id('address')" :label="t('property.address')">
      <Input :id="id('address')" v-model="draft.address" autocomplete="off" :placeholder="t('propertyForm.addressPlaceholder')" data-property-address />
    </FormField>
    <AdvancedFields v-if="fields.payDay && !inRent" :label="t('propertyForm.areaAndPayDay')" :default-open="Boolean(draft.area || draft.payDay)" data-property-more>
      <div class="grid grid-cols-2 gap-3">
        <FormField :for="id('area')" :label="areaLabel" :error="props.error('area')">
          <Input :id="id('area')" v-model="draft.area" inputmode="decimal" autocomplete="off" />
        </FormField>
        <FormField :for="id('pay-day')" :label="t('utilities.payDay')" :error="props.error('payDay')">
          <DayOfMonthPicker field :id="id('pay-day')" v-model="payDay" :title="t('utilities.payDay')" :invalid="Boolean(props.error('payDay'))" />
        </FormField>
      </div>
    </AdvancedFields>
    <FormField v-else-if="fields.area && !inRent" :for="id('area')" :label="areaLabel" :error="props.error('area')">
      <Input :id="id('area')" v-model="draft.area" inputmode="decimal" autocomplete="off" />
    </FormField>
    <slot v-if="fields.purchase && props.purchaseRecorded" name="purchase" />
    <template v-else-if="fields.purchase">
      <FormField :for="id('purchase-price')" :label="t('propertyForm.purchasePrice')" :error="props.error('purchasePrice')">
        <slot name="price" :id="id('purchase-price')" :invalid="Boolean(props.error('purchasePrice'))" />
      </FormField>
      <FormField :for="id('purchased-at')" :label="t('propertyForm.purchasedAt')">
        <DateTimePicker :id="id('purchased-at')" v-model="draft.purchasedAt" />
      </FormField>
    </template>
  </div>
</template>
