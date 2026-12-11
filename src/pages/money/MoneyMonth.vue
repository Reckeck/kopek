<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChartPie } from 'lucide-vue-next'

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
import BasisNote from './ui/BasisNote.vue'
import BudgetHeader from './ui/BudgetHeader.vue'
import TaxesEntry from './ui/TaxesEntry.vue'
import BudgetTodo from './ui/budget/BudgetTodo.vue'
import FlowBlock from './ui/flow/FlowBlock.vue'
import FlowFree from './ui/flow/FlowFree.vue'
import FlowPanel from './ui/flow/FlowPanel.vue'

/**
 * «Месяц» (`/money`, budget rework W3): the chosen month as one flow of money, in reading order — what is free for
 * flexible spending and at which pace · what to do · the income cut into its uses · the groups (income, mandatory,
 * put aside, flexible, other), each "actual of planned" (`get_month_flow`, `get_budget_actions`, the budget
 * currency). A group opens in place; a row opens its detail in the page's panel (a sheet on a phone) with the
 * running total against the usual month and the operations behind the figure. A closed month reads the same without
 * what is still expected and without the per-day line.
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
    <Skeleton v-if="!data || page.actions.isPending.value || !basis.loaded.value" class="h-72 w-full rounded-lg" />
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
      <FlowFree :flow="data" @plan="sheets.show('plan')" />
      <BudgetTodo :page="page" />
      <FlowBlock :page="page" :flow="data" />
      <TaxesEntry />
    </template>
    <FlowPanel v-if="phone && data" phone :page="page" :flow="data" />
    <template v-if="!phone" #panel>
      <TxCardHost>
        <CryptoOpPanelHost><FlowPanel v-if="data && (page.picked.value || movedOpen)" :phone="false" :page="page" :flow="data" /></CryptoOpPanelHost>
      </TxCardHost>
    </template>
  </PageColumn>
  <LimitsSheet :open="sheets.isOpen('limits')" :month="page.shown.month.value" :focus-category-id="sheets.focus.value" @update:open="sheets.setOpen('limits', $event)" />
  <PlanSheet :open="sheets.isOpen('plan')" :month="page.shown.month.value" @update:open="sheets.setOpen('plan', $event)" />
  <SavingsSheet :open="sheets.isOpen('goals')" @update:open="sheets.setOpen('goals', $event)" />
</template>
