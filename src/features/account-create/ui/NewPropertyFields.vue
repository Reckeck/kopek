<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { PendingAttachment } from '@/features/attachment-edit/@x/account-create'
import { MoneyInput } from '@/entities/currency'
import { type PropertyDraft, type PropertyField, PropertyFields } from '@/entities/store'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type RentTermsDraft, type RentTermsField, RentTermsFields } from '@/features/utility-edit/@x/account-create'

/**
 * «Имущество» of «Новый счёт» (owner Q75, 29.11; 07.12): the kind first, then the name — with a hint by the kind, and
 * for a car filled from «Марка и модель» until a name is typed — and the kind's fields. The purchase price carries the
 * property's currency (one `MoneyInput`, as the money accounts' opening sum). A rented home asks its rent instead
 * (entered once): the shared rent block, which holds the home's currency, address and area too.
 */
const props = defineProps<{ error: (field: PropertyField | RentTermsField | 'name') => string | undefined }>()
const draft = defineModel<PropertyDraft>({ required: true })
const rent = defineModel<RentTermsDraft>('rent', { required: true })
const pages = defineModel<PendingAttachment[]>('pages', { required: true })
const name = defineModel<string>('name', { required: true })
const { t } = useI18n()
/** The name the car's model last gave: a name the user typed differs from it and is left alone. */
let fromModel = ''
watch(
  () => draft.value.model,
  (model) => {
    if (name.value.trim() !== fromModel) return
    fromModel = model.trim()
    name.value = fromModel
  },
)
const nameError = computed(() => props.error('name'))
</script>

<template>
  <PropertyFields v-model="draft" id-prefix="new-property" :error="props.error" rent-owns-facts>
    <template #name="{ kind }">
      <FormField for="new-account-name" :label="t('newAccount.name')" required :error="nameError">
        <Input
          id="new-account-name"
          v-model="name"
          autocomplete="off"
          :placeholder="t(`propertyForm.namePlaceholder.${kind}`)"
          :aria-invalid="Boolean(nameError) || undefined"
        />
      </FormField>
    </template>
    <template #rent>
      <RentTermsFields v-model="rent" v-model:pages="pages" id-prefix="new-property" :error="props.error" auto-settle data-new-property-rent />
    </template>
    <template #price="{ id, invalid }">
      <MoneyInput
        :id="id"
        v-model:amount="draft.purchasePrice"
        v-model:currency="draft.currency"
        placeholder="0"
        :calculator="false"
        :kinds="['fiat']"
        :invalid="invalid"
        data-new-property-price
      />
    </template>
  </PropertyFields>
</template>
