<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import TaxCardHead from './TaxCardHead.vue'

/**
 * The УСН «Доходы минус расходы» board (board «Tax board — USN 15»): the year's tax, the expenses by standing (accepted,
 * without a document, not on the list) and how the tax is counted, the minimum tax included.
 */
const props = defineProps<{ usn: UsnExpenseBoard; asOf: string }>()
const { t } = useI18n()
const groups = computed(() => [
  { key: 'accepted', group: props.usn.accepted },
  { key: 'no_document', group: props.usn.no_document },
  { key: 'not_listed', group: props.usn.not_listed },
])
const rows = computed(() => [
  { key: 'income', amount: props.usn.income },
  { key: 'expenses', amount: `-${props.usn.accepted.amount}` },
  { key: 'base', amount: props.usn.base },
  { key: 'tax', amount: props.usn.tax, rate: props.usn.rate },
  { key: 'minimum', amount: props.usn.minimum },
  { key: 'payable', amount: props.usn.payable },
])
const settings = { name: 'settings', query: { section: 'taxes' } }
</script>

<template>
  <Card flush class="grid gap-1 rounded-xl p-5" data-tax-hero>
    <p class="text-sm text-muted-foreground">{{ t('taxBoard.usn15.heroTitle', { year: usn.year }) }}</p>
    <p class="figure"><Money :amount="usn.payable" currency="rub" :decimals="0" /></p>
    <p class="text-sm text-muted-foreground">
      {{ t('taxBoard.income') }} <Money :amount="usn.income" currency="rub" :decimals="0" /> · {{ t('taxBoard.usn15.regime', { rate: usn.rate }) }}
    </p>
  </Card>
  <Card flush class="overflow-hidden" data-tax-usn15-expenses>
    <TaxCardHead :title="t('taxBoard.usn15.expenses')" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="row in groups" :key="row.key" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-expense="row.key">
        <span class="text-muted-foreground">{{ t(`taxBoard.usn15.group.${row.key}`, { count: row.group.count }) }}</span>
        <Money
          :amount="row.group.amount"
          currency="rub"
          :decimals="0"
          class="font-medium"
          :class="row.key === 'no_document' && Number(row.group.amount) > 0 && 'text-destructive'"
        />
      </div>
    </div>
    <p v-if="Number(usn.document_saving) > 0" class="px-4 pb-4 text-sm text-muted-foreground" data-tax-document-saving>
      {{ t('taxBoard.usn15.saving') }} <Money :amount="usn.document_saving" currency="rub" :decimals="0" />
    </p>
  </Card>
  <Card flush class="overflow-hidden" data-tax-how>
    <TaxCardHead :title="t('taxBoard.how')" :link="t('taxBoard.changeRates')" :to="settings" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-how="row.key">
        <span class="text-muted-foreground">{{ t(`taxBoard.usn15.row.${row.key}`, { rate: row.rate }) }}</span>
        <Money :amount="row.amount" currency="rub" :decimals="0" class="font-medium" />
      </div>
    </div>
  </Card>
</template>
