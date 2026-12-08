<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarRange } from 'lucide-vue-next'

import { REPORT_BASES, type ReportBasis, useReportBasisStore } from '@/shared/store'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useSaveBasis } from '../model/use-save-basis'

/**
 * «По периоду / По дате денег» (spec redesign-b B12): how the Budget page and its reports count an operation — in the
 * month it is for (a salary for October in October) or in the month the money moved. One choice for every screen
 * that shows it, kept in the vault (BQ4); screens that read money moments (accounts, balance, forecast) have no switch.
 *
 * It is a reading setting, not navigation, so it does not look like tabs (owner, budget rework W3c): a quiet chip
 * that names the reading and opens the two choices, each with its one-line meaning.
 */
const { t } = useI18n()
const store = useReportBasisStore()
const save = useSaveBasis()
const options = computed(() =>
  REPORT_BASES.map((value) => ({ value, label: t(`reportBasis.${value}`), hint: t(`reportBasis.meaning.${value}`) })),
)
const model = computed({
  get: () => store.basis,
  set: (value: string) => {
    store.set(value as ReportBasis)
    save.mutate(value as ReportBasis)
  },
})
</script>

<template>
  <div class="w-fit max-w-full min-w-0" data-basis-switch :data-basis="store.basis" data-tour="basis-switch">
    <OptionPicker
      v-model="model"
      variant="chip"
      size="sm"
      class="max-w-full text-muted-foreground"
      :icon="CalendarRange"
      :options="options"
      :title="t('reportBasis.label')"
      :aria-label="t('reportBasis.label')"
      data-basis-chip
    />
  </div>
</template>
