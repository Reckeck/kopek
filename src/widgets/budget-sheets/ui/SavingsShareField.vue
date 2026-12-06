<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { AmountInput } from '@/shared/ui/amount-input'
import { FormField } from '@/shared/ui/form-field'

/** The share of income put aside, edited as a percent; a field of the plan's draft (stored on «Применить»). */
const props = defineProps<{ error?: string }>()
const percent = defineModel<string>({ required: true })
const { t } = useI18n()
</script>

<template>
  <FormField for="savings-rate" :label="t('settings.savingsRate')" :hint="t('settings.savingsRateHint')" :error="props.error" required>
    <AmountInput id="savings-rate" v-model="percent" class="w-32" data-savings-share data-tour="plan-share" />
  </FormField>
</template>
