<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import TaxCardHead from './TaxCardHead.vue'

/** «Как посчитано» (board «Tax board»): income, the tax, less the contributions, payable, the advances, what is left. */
const props = defineProps<{ usn: UsnIncomeBoard }>()
const { t } = useI18n()
const rows = computed(() => [
  { key: 'income', amount: props.usn.income },
  { key: 'tax', amount: props.usn.tax, rate: props.usn.rate },
  { key: 'reduction', amount: `-${props.usn.reduction}` },
  { key: 'payable', amount: props.usn.payable },
  { key: 'advances', amount: `-${props.usn.advances_paid}` },
  { key: 'left', amount: props.usn.left },
])
const settings = { name: 'settings', query: { section: 'taxes' } }
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-how>
    <TaxCardHead :title="t('taxBoard.how')" :link="t('taxBoard.changeRates')" :to="settings" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-how="row.key">
        <span class="text-muted-foreground">{{ t(`taxBoard.howRow.${row.key}`, { rate: row.rate }) }}</span>
        <Money :amount="row.amount" currency="rub" :decimals="0" class="font-medium" />
      </div>
    </div>
  </Card>
</template>
