<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'

/**
 * The header figure of a rented home (owner 07.12, D4 — supersedes Q100b on the account page): the rent a month, the
 * figure of this account. A home whose rent is not set yet keeps the word «Аренда».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), placeholderData: keepPreviousData })
const rent = computed(() => {
  const item = utilities.data.value?.find((row) => row.active && row.property_id === props.store.id && 'housing' in row.kind)
  return item && 'housing' in item.kind ? { amount: item.kind.housing.amount, currency: item.currency } : null
})
</script>

<template>
  <span v-if="rent" data-account-rent-figure>
    <Money :amount="rent.amount" :currency="rent.currency" :decimals="0" />
    <span class="text-base font-normal text-muted-foreground"> / {{ t('rentContract.perMonth') }}</span>
  </span>
  <span v-else class="text-muted-foreground" data-account-figure-label>{{ t('propertyRent.toggle') }}</span>
</template>
