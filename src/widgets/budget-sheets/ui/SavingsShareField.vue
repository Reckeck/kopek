<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { AmountInput } from '@/shared/ui/amount-input'
import { FormField } from '@/shared/ui/form-field'
import { useSettingsStore } from '@/shared/store/settings'

import { useVaultPersist } from '../model/use-vault-persist'

/** The share of income put aside, stored as 0..1 and edited as a percent. */
const { t } = useI18n()
const settings = useSettingsStore()
const persist = useVaultPersist()
const percent = ref('')
const rateError = ref<string>()
watch(
  () => settings.vault?.savings_rate,
  (rate) => {
    percent.value = rate === undefined ? '' : String(Math.round(Number(rate) * 10_000) / 100)
  },
  { immediate: true },
)

function saveRate() {
  const value = Number(percent.value.replace(',', '.'))
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    rateError.value = t('settings.savingsRateInvalid')
    return
  }
  rateError.value = undefined
  const rate = String(value / 100)
  if (rate !== settings.vault?.savings_rate) void persist({ savings_rate: rate })
}
</script>

<template>
  <FormField for="savings-rate" :label="t('settings.savingsRate')" :hint="t('settings.savingsRateHint')" :error="rateError">
    <AmountInput id="savings-rate" v-model="percent" class="w-32" data-savings-share @change="saveRate" />
  </FormField>
</template>
