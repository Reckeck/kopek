<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Download, FileText, Percent, Receipt } from 'lucide-vue-next'

import { useTaxBoard, useTaxSettings } from '@/features/tax-settings-edit'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import NpdBoardCards from './NpdBoardCards.vue'
import TaxBoardHero from './TaxBoardHero.vue'
import TaxDeadlinesCard from './TaxDeadlinesCard.vue'
import TaxHowCard from './TaxHowCard.vue'
import TaxQuartersCard from './TaxQuartersCard.vue'
import TaxSetAsideCard from './TaxSetAsideCard.vue'
import UsnExpenseCards from './UsnExpenseCards.vue'

/**
 * «Налоги» (boards «Tax board», «quarter», «contributions»; spec redesign-b v3.5, v35-q11, ADR 07): the year chips and
 * the regime, the summary, the nearest deadlines, the quarters, «Как посчитано», «Отложено на налоги» and the way to
 * the documents. An estimate from the settings' rates. Off, it leads to Settings.
 * НПД and УСН 15 have their own cards (T131); «Экспорт для налоговой» opens the export (T133).
 */
const { t } = useI18n()
const router = useRouter()
useScreenTitle(() => t('taxBoard.title'))
const thisYear = new Date().getFullYear()
const year = ref(thisYear)
const settings = useTaxSettings()
const on = computed(() => {
  const value = settings.data.value?.settings
  return Boolean(value?.enabled && value.regime !== 'none')
})
const board = useTaxBoard(on, year)
const data = computed(() => board.data.value)
const usn = computed(() => data.value?.usn_income)
const regime = computed(() => settings.data.value?.settings.regime ?? 'none')
const toSettings = () => router.push({ name: 'settings', query: { section: 'taxes' } })
const CHIP = 'rounded-full px-4 text-sm font-normal'
</script>

<template>
  <PageColumn data-taxes-page>
    <EmptyState
      v-if="settings.data.value && !on"
      :icon="Percent"
      :title="t('taxBoard.offTitle')"
      :description="t('taxBoard.offText')"
      data-taxes-off
    >
      <Button @click="toSettings">{{ t('taxBoard.setUp') }}</Button>
    </EmptyState>
    <template v-else-if="on">
      <div class="flex flex-wrap gap-2" data-tax-years data-tour="taxes-years">
        <Button
          v-for="option in [thisYear, thisYear - 1]"
          :key="option"
          :variant="year === option ? 'default' : 'outline'"
          size="sm"
          :class="[CHIP, year !== option && 'bg-card']"
          :aria-pressed="year === option"
          :data-tax-year="option"
          @click="year = option"
        >
          {{ option }}
        </Button>
        <Button variant="outline" size="sm" :class="[CHIP, 'gap-1.5 bg-card']" data-tax-regime-chip @click="toSettings">
          <Percent class="size-4" />{{ t(`taxSettings.regime.${regime}`) }}
        </Button>
      </div>
      <SectionState :loading="board.isPending.value" :error="board.error.value" skeleton="report" @retry="board.refetch()">
        <template v-if="data && usn">
          <TaxBoardHero :board="data" :usn="usn" />
          <TaxDeadlinesCard :board="data" />
          <TaxQuartersCard :usn="usn" :as-of="data.as_of" />
          <TaxHowCard :usn="usn" />
          <TaxSetAsideCard :board="data" />
        </template>
        <NpdBoardCards v-else-if="data?.npd" :npd="data.npd" :as-of="data.as_of" />
        <template v-else-if="data?.usn_expense">
          <UsnExpenseCards :usn="data.usn_expense" :as-of="data.as_of" />
          <TaxDeadlinesCard :board="data" />
          <TaxSetAsideCard :board="data" />
        </template>
        <p v-else-if="data" class="rounded-md bg-muted px-4 py-3 text-sm" data-tax-regime-soon>{{ t(`taxBoard.soon.${regime}`) }}</p>
      </SectionState>
      <div class="flex flex-wrap gap-2">
        <Button class="gap-2" data-tax-export-open @click="router.push({ name: 'money-tax-export' })">
          <Download class="size-5" />{{ t('taxBoard.export') }}
        </Button>
        <Button variant="outline" class="gap-2" data-tax-documents @click="router.push({ name: 'documents' })">
          <FileText class="size-5" />{{ t('taxBoard.documents') }}
        </Button>
        <Button variant="outline" class="gap-2" data-tax-paid-open @click="router.push({ name: 'money-operations', query: { view: 'taxes' } })">
          <Receipt class="size-5" />{{ t('taxesPaid.fromTaxes') }}
        </Button>
      </div>
      <p v-if="data && !data.rates_confirmed" class="rounded-md bg-muted px-4 py-3 text-sm" data-tax-rates-check>
        {{ t('taxBoard.ratesCheck') }}
      </p>
      <p class="text-xs text-muted-foreground" data-tax-footnote>
        {{ t('taxBoard.footnote') }}
      </p>
    </template>
  </PageColumn>
</template>
