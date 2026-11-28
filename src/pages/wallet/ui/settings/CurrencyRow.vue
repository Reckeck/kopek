<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker, currencyName } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'

import { accountCurrency } from '../../lib/account-facts'
import { useStoreCurrency } from '../../model/use-store-currency'
import SettingsRow from './SettingsRow.vue'

/**
 * «Валюта» of «Общее» (Q72): the currency a cash or an unbound bank account is kept in (`Store.currency`) — what it reads
 * in before money lands on it and what Quick add starts in there. The shared CurrencyPicker; a pick saves at once.
 */
const props = defineProps<{ overview: StoreOverview }>()
const { t, locale } = useI18n()
const update = useStoreCurrency()

// The chosen currency itself; an account that never had one shows what it reads in.
const code = computed(() => (props.overview.store.currency?.trim() || accountCurrency(props.overview)).toUpperCase())
const value = computed(() => `${currencySymbol(code.value)} ${currencyName(code.value, locale.value)}`.trim())
const picked = computed({
  get: () => code.value,
  set: (next: string) => {
    const store = props.overview.store
    if (!next || next.toUpperCase() === code.value) return
    update.mutate({ id: store.id, currency: next.toUpperCase(), before: store.currency ?? null })
  },
})
</script>

<template>
  <CurrencyPicker v-model="picked" label="" :kinds="['fiat']">
    <template #trigger="{ open }">
      <SettingsRow :label="t('accountSettings.currency')" :value="value" data-account-currency @click="open" />
    </template>
  </CurrencyPicker>
</template>
