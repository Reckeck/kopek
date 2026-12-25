<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'
import { Money } from '@/entities/currency'
import { useFlowRowDays } from '@/entities/report'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

import { automationOf, categoryOf, daysKeyOf, rowPending, type FlowPick } from '../../lib/flow-view'
import { useBasisMarks } from '../../model/use-basis-diff'
import type { BudgetPage } from '../../model/use-budget-page'
import { useFlowOperations } from '../../model/use-flow-operations'
import FlowCumulativeChart from './FlowCumulativeChart.vue'

/**
 * What a flow row opens, in reading order: the name and "actual of planned" · the running total against the usual
 * month (a category, the whole flexible group) or the schedule (a payment) · the limit and rule buttons · the
 * operations the figure is made of. The same body sits in the desktop panel and in the phone's sheet.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; picked: FlowPick; fill?: boolean }>()
const { t } = useI18n()

const row = computed(() => props.picked.row)
const currency = computed(() => props.flow.currency)
const name = computed(() => (row.value ? props.page.rowName(row.value) : t('monthFlow.row.allFlexible')))
const actual = computed(() => row.value?.actual ?? props.picked.group.actual)
const of = computed(() => (row.value ? (row.value.limit ?? row.value.planned) : props.picked.group.planned))
const usual = computed(() => (row.value ? row.value.usual : props.picked.group.usual))
const pending = computed(() => row.value !== null && rowPending(row.value))
const category = computed(() => categoryOf(props.picked.key))
const automation = computed(() => automationOf(props.picked.key))
const daysKey = computed(() => daysKeyOf(props.picked.key))
const days = useFlowRowDays(() => props.flow.month, daysKey)
const marks = useBasisMarks()
const operations = useFlowOperations(() => props.flow.month, () => props.picked.txIds)
const iso = (date: string) => formatDayMonth(`${date.slice(0, 10)}T12:00:00`)
const foreign = computed(() => row.value?.native && row.value.native.currency.toLowerCase() !== currency.value.toLowerCase())
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 py-4" data-flow-detail :data-flow-key="props.picked.key">
    <header class="grid min-w-0 gap-1 px-4 pr-14">
      <p class="text-xs text-muted-foreground">{{ t(`monthFlow.group.${props.picked.kind}`) }}</p>
      <h2 class="text-lg font-medium" data-flow-detail-name>{{ name }}</h2>
      <p class="text-sm text-muted-foreground" data-flow-detail-sum>
        <i18n-t v-if="of !== null && !pending" keypath="monthFlow.detail.of" tag="span">
          <template #actual><Money class="font-medium text-foreground" :amount="actual" :currency="currency" :decimals="0" /></template>
          <template #planned><Money :amount="of" :currency="currency" :decimals="0" /></template>
        </i18n-t>
        <Money v-else class="font-medium text-foreground" :amount="pending ? of : actual" :currency="currency" :decimals="0" />
        <template v-if="foreign && row?.native"> · <Money :amount="row.native.amount" :currency="row.native.currency.toLowerCase()" :decimals="0" /></template>
        <template v-if="usual !== null">
          ·
          <i18n-t keypath="monthFlow.detail.usual" tag="span">
            <template #amount><Money :amount="usual" :currency="currency" :decimals="0" /></template>
          </i18n-t>
        </template>
      </p>
    </header>
    <FlowCumulativeChart
      v-if="daysKey"
      class="px-4"
      :days="days.data.value ?? null"
      :limit="row?.limit != null ? Number(row.limit) : null"
      :currency="currency"
      :running="props.flow.running"
      :usual-months="props.flow.usual_months"
    />
    <dl v-else-if="row && (row.occurrence || row.day)" class="grid gap-1.5 px-4 text-sm" data-flow-schedule>
      <div class="flex justify-between gap-3">
        <dt class="text-muted-foreground">{{ t('monthFlow.detail.day') }}</dt>
        <dd>{{ row.occurrence ? iso(row.occurrence.date) : t('payments.day', { day: row.day }) }}</dd>
      </div>
      <div v-if="row.occurrence?.planned_date" class="flex justify-between gap-3" data-flow-moved>
        <dt class="text-muted-foreground">{{ t('monthFlow.detail.scheduled') }}</dt>
        <dd>{{ iso(row.occurrence.planned_date) }}</dd>
      </div>
      <div class="flex justify-between gap-3">
        <dt class="text-muted-foreground">{{ t('monthFlow.detail.state') }}</dt>
        <dd :class="row.status === 'overdue' && 'text-destructive'">{{ t(`monthFlow.state.${row.status}`) }}</dd>
      </div>
    </dl>
    <ButtonRow v-if="category !== null || automation !== null || props.picked.kind === 'flexible'" class="gap-2 px-4" data-flow-actions>
      <Button v-if="props.picked.kind === 'flexible'" data-flow-limit @click="props.page.sheets.show('limits', category ?? undefined)">
        {{ t(row?.limit != null || category === null ? 'monthFlow.detail.limit' : 'monthFlow.detail.setLimit') }}
      </Button>
      <Button v-if="category" variant="outline" data-flow-category @click="props.page.categoryOf(category)">{{ t('monthFlow.detail.category') }}</Button>
      <Button v-if="category" variant="outline" data-flow-rule @click="props.page.ruleOf(category)">{{ t('monthFlow.detail.rule') }}</Button>
      <Button v-if="automation" variant="outline" data-flow-payment @click="props.page.paymentOf(automation)">{{ t('monthFlow.detail.payment') }}</Button>
    </ButtonRow>
    <OperationsFeed
      v-if="props.picked.txIds.length || !pending"
      :title="t('monthFlow.detail.operations')"
      :items="operations.items.value"
      :purchase-items="operations.purchases.value"
      :pending="operations.pending.value"
      :rows="5"
      :marks="marks"
      bare
      :fill="props.fill"
      pad="panel"
      day-last
      counted
      :journal="false"
      :empty-title="t('monthFlow.detail.noOperations')"
      data-flow-feed
      data-tour="flow-feed"
    />
  </div>
</template>
