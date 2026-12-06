<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { FormField } from '@/shared/ui/form-field'
import { AmountInput } from '@/shared/ui/amount-input'
import { OptionPicker } from '@/shared/ui/option-picker'

/**
 * «Другие настройки» of the plan: a usual month for a vault without history (blank = not set), how the day's
 * allowance is counted and the time zone. Fields of the plan's draft: nothing is stored until «Применить».
 */
const props = defineProps<{ incomeError?: string; expensesError?: string }>()
const manualIncome = defineModel<string>('manualIncome', { required: true })
const manualExpenses = defineModel<string>('manualExpenses', { required: true })
const mode = defineModel<DailyBudgetMode>('mode', { required: true })
const timezone = defineModel<string>('timezone', { required: true })
const { t } = useI18n()

/** Every zone the platform knows; the OS zone is the empty choice. */
const zones = (() => {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return []
  }
})()
const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const zoneOptions = computed(() => [
  { value: '', label: t('settings.timezoneSystem', { zone: systemZone }) },
  ...zones.map((zone) => ({ value: zone, label: zone })),
])
const dailyModeOptions = computed(() => [
  { value: 'month', label: t('settings.dailyBudget.month') },
  { value: 'until_income', label: t('settings.dailyBudget.until_income') },
])
</script>

<template>
  <section class="grid gap-4 rounded-lg border border-border bg-card p-4" data-budget-settings>
    <h3 class="heading-card">{{ t('settings.budgetTitle') }}</h3>

    <div class="grid gap-1.5">
      <div class="flex flex-wrap gap-3">
        <FormField for="manual-income" :label="t('settings.manualIncome')" :error="props.incomeError">
          <AmountInput id="manual-income" v-model="manualIncome" class="w-40" />
        </FormField>
        <FormField for="manual-expenses" :label="t('settings.manualExpenses')" :error="props.expensesError">
          <AmountInput id="manual-expenses" v-model="manualExpenses" class="w-40" />
        </FormField>
      </div>
      <p class="text-xs text-muted-foreground">{{ t('settings.manualHint') }}</p>
    </div>

    <FormField for="daily-budget-mode" :label="t('settings.dailyBudgetMode')" :hint="t('settings.dailyBudgetHint')">
      <OptionPicker
        id="daily-budget-mode"
        :model-value="mode"
        :title="t('settings.dailyBudgetMode')"
        :options="dailyModeOptions"
        @update:model-value="(value) => (mode = value as DailyBudgetMode)"
      />
    </FormField>

    <FormField for="timezone" :label="t('settings.timezone')" :hint="t('settings.timezoneHint')">
      <OptionPicker
        id="timezone"
        :model-value="timezone"
        :title="t('settings.timezone')"
        :options="zoneOptions"
        @update:model-value="(value) => (timezone = value)"
      />
    </FormField>
  </section>
</template>
