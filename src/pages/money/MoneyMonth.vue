<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChartPie } from 'lucide-vue-next'

import { AutomationEditorHost } from '@/widgets/automation-list'
import { LimitsSheet, PlanSheet, SavingsSheet } from '@/widgets/budget-sheets'
import { CryptoOpPanelHost } from '@/widgets/crypto-operations'
import { TxCardHost } from '@/widgets/tx-card'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { Skeleton } from '@/shared/ui/skeleton'

import { MOVED_KEY, flowEmpty } from './lib/flow-view'
import { provideBasisDiff } from './model/use-basis-diff'
import { provideBasisFlip } from './model/use-basis-was'
import { useBudgetPage } from './model/use-budget-page'
import { usePaymentKit } from './model/payment-kit'
import { useMonthView } from './model/use-month-view'
import { currencyOfKey, useCurrencyBlock } from './model/use-currency-block'
import BasisNote from './ui/BasisNote.vue'
import BudgetHeader from './ui/BudgetHeader.vue'
import CurrencyPanel from './ui/currency/CurrencyPanel.vue'
import MonthCurrencies from './ui/currency/MonthCurrencies.vue'
import FlowPanel from './ui/flow/FlowPanel.vue'
import MonthChart from './ui/month/MonthChart.vue'
import MonthHero from './ui/month/MonthHero.vue'
import MonthMandatory from './ui/month/MonthMandatory.vue'
import MonthOptional from './ui/month/MonthOptional.vue'
import MonthSavings from './ui/month/MonthSavings.vue'
import MonthSkipped from './ui/month/MonthSkipped.vue'

/**
 * «Месяц» (`/money`, budget v2): the chosen month top to bottom — the headline (per day / left), the non-mandatory
 * spending by day, «Необязательные», «Обязательные», «Отложено» (`get_month_flow`, the budget currency). On a wide
 * container the blocks under the chart stand in two columns: non-mandatory and savings left, mandatory right (D7).
 * A row opens its detail in the page's panel (a sheet on a phone), a payment its editor there (`?edit=` / `?new=regular`,
 * D11). A closed month (any before the running one) reads
 * without what is still expected. Under the blocks, «По валютам» (Q7): the money held now per currency; a currency opens
 * its accounts and operations in the same panel.
 */
const { t } = useI18n()
const page = useBudgetPage()
const phone = useIsPhone()
const data = page.data
const empty = computed(() => data.value !== null && flowEmpty(data.value))
const sheets = page.sheets
const basis = provideBasisDiff(page.shown.month)
provideBasisFlip(page.shown.month)
const movedOpen = computed(() => page.selected.value === MOVED_KEY)
const view = useMonthView(page)
const paymentKit = usePaymentKit()
const currencies = useCurrencyBlock()
const currencyOpen = computed(() => currencyOfKey(page.selected.value) !== null)
</script>

<template>
  <PageColumn>
    <BudgetHeader :shown="page.shown" :one-reading="basis.oneReading.value" />
    <BasisNote
      v-if="data && basis.diff.value && !basis.diff.value.same"
      class="-mt-2"
      :diff="basis.diff.value"
      :other="basis.otherBasis.value"
      :currency="data.currency"
      :open="movedOpen"
      @moved="page.pick(MOVED_KEY)"
    />
    <Skeleton v-if="!data || !basis.loaded.value" class="h-72 w-full rounded-lg" />
    <EmptyState
      v-else-if="empty"
      class="mt-8 border-transparent bg-transparent"
      :icon="ChartPie"
      :title="t('monthFlow.empty.title')"
      :description="t('monthFlow.empty.hint')"
      data-month-empty
    >
      <Button variant="outline" data-bar="plan" @click="sheets.show('plan')">{{ t('budgetTabs.action.plan') }}</Button>
    </EmptyState>
    <template v-else>
      <MonthHero :flow="data" :phase="view.phase.value" data-month-block="hero" @plan="sheets.show('plan')" />
      <MonthChart v-if="view.chart.value" :page="page" :flow="data" :model="view.chart.value" data-month-block="chart" />
      <div class="min-w-0 @container" data-month-blocks>
        <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 @4xl:grid-cols-2 lg:gap-6">
          <MonthOptional
            v-if="view.optional.value"
            class="@4xl:col-start-1 @4xl:row-start-1"
            :page="page"
            :flow="data"
            :block="view.optional.value"
            data-month-block="optional"
          />
          <MonthMandatory
            v-if="view.mandatory.value"
            class="@4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1"
            :page="page"
            :flow="data"
            :block="view.mandatory.value"
            :closed="view.closed.value"
            data-month-block="mandatory"
          />
          <MonthSavings
            v-if="view.savings.value"
            class="@4xl:col-start-1"
            :page="page"
            :flow="data"
            :block="view.savings.value"
            data-month-block="savings"
          />
        </div>
      </div>
      <MonthCurrencies :page="page" :flow="data" :block="currencies" />
      <MonthSkipped :flow="data" />
    </template>
    <FlowPanel v-if="phone && data" phone :page="page" :flow="data" />
    <CurrencyPanel v-if="phone && data" phone :page="page" :block="currencies" :budget-currency="data.currency" />
    <AutomationEditorHost v-if="phone" :kit="paymentKit" :account="null" phone />
    <template v-if="!phone" #panel>
      <TxCardHost>
        <CryptoOpPanelHost>
          <FlowPanel v-if="data && (page.picked.value || movedOpen)" :phone="false" :page="page" :flow="data" />
          <CurrencyPanel v-else-if="data && currencyOpen" :phone="false" :page="page" :block="currencies" :budget-currency="data.currency" />
          <AutomationEditorHost :kit="paymentKit" :account="null" :phone="false" />
        </CryptoOpPanelHost>
      </TxCardHost>
    </template>
  </PageColumn>
  <LimitsSheet :open="sheets.isOpen('limits')" :month="page.shown.month.value" :focus-category-id="sheets.focus.value" @update:open="sheets.setOpen('limits', $event)" />
  <PlanSheet :open="sheets.isOpen('plan')" :month="page.shown.month.value" @update:open="sheets.setOpen('plan', $event)" />
  <SavingsSheet :open="sheets.isOpen('goals')" @update:open="sheets.setOpen('goals', $event)" />
</template>
