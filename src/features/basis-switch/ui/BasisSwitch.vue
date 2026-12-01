<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { REPORT_BASES, type ReportBasis, useReportBasisStore } from '@/shared/store'
import { Tabs } from '@/shared/ui/tabs'

import { useSaveBasis } from '../model/use-save-basis'

/**
 * «По периоду / По дате денег» (spec redesign-b B12): how the Budget page and its reports count an operation — in the
 * month it is for (a salary for October in October) or in the month the money moved. One choice for every screen
 * that shows it, kept in the vault (BQ4); screens that read money moments (accounts, balance, forecast) have no switch.
 */
const { t } = useI18n()
const store = useReportBasisStore()
const save = useSaveBasis()
const tabs = computed(() => REPORT_BASES.map((value) => ({ value, label: t(`reportBasis.${value}`) })))
const model = computed({
  get: () => store.basis,
  set: (value: string) => {
    store.set(value as ReportBasis)
    save.mutate(value as ReportBasis)
  },
})
</script>

<template>
  <div class="w-fit max-w-full" :title="t('reportBasis.hint')" data-basis-switch data-tour="basis-switch">
    <Tabs v-model="model" :tabs="tabs" look="segmented" :aria-label="t('reportBasis.label')" />
  </div>
</template>
