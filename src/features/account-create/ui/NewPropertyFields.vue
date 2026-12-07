<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { CurrencyPicker, currencyName } from '@/entities/currency'
import { type PropertyDraft, type PropertyField, PropertyFields } from '@/entities/store'
import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { PICKER_ROW } from '@/shared/ui/interactive'

import { type RentTermsDraft, type RentTermsField, RentTermsFields } from '@/features/utility-edit/@x/account-create'

/**
 * «Имущество» of «Новый счёт» (owner Q75, 29.11): the kind and its fields, then the currency its purchase and value
 * are counted in — the same row as the money accounts' «Валюта». A rented home asks its rent instead (owner 07.12, entered
 * once): the shared rent block, which holds the home's currency, address and area too.
 */
const props = defineProps<{ error: (field: PropertyField | RentTermsField) => string | undefined }>()
const draft = defineModel<PropertyDraft>({ required: true })
const rent = defineModel<RentTermsDraft>('rent', { required: true })
const { t, locale } = useI18n()
const label = computed(() => {
  const name = currencyName(draft.value.currency, locale.value)
  return name.charAt(0).toUpperCase() + name.slice(1)
})
</script>

<template>
  <PropertyFields v-model="draft" id-prefix="new-property" :error="props.error" rent-owns-facts>
    <template #rent>
      <RentTermsFields v-model="rent" id-prefix="new-property" :error="props.error" data-new-property-rent />
    </template>
    <template #currency>
      <CurrencyPicker v-model="draft.currency" label="" :kinds="['fiat']">
        <template #trigger="{ open }">
          <Button
            type="button"
            variant="row"
            :class="[PICKER_ROW, 'min-h-13 rounded-none border-b border-border py-0 text-body']"
            data-new-property-currency
            @click="open"
          >
            <span class="text-muted-foreground">{{ t('newAccount.currency') }}</span>
            <span class="ml-auto inline-flex min-w-0 items-center gap-1 font-medium">
              <span class="truncate">{{ currencySymbol(draft.currency) }} {{ label }}</span>
              <ChevronRight class="size-4 shrink-0 text-tertiary" />
            </span>
          </Button>
        </template>
      </CurrencyPicker>
    </template>
  </PropertyFields>
</template>
