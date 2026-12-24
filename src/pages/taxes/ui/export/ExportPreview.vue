<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { kudirQuarters } from '../../lib/tax-export'
import TaxCardHead from '../TaxCardHead.vue'

/**
 * The preview of an export before its files (boards «Tax export — KUDiR preview», «USN declaration data»,
 * «self-employed register», «for accountant»): the latest rows first, «Все N» in the card's head shows the rest; КУДиР adds its quarter totals.
 */
const props = defineProps<{ data: TaxExportData }>()
const { t } = useI18n()
const all = ref(false)
const SHOWN = 5
const kudir = computed(() => [...props.data.kudir].reverse())
const operations = computed(() => [...props.data.operations].reverse())
const quarters = computed(() => kudirQuarters(props.data.kudir))
const count = computed(() => (props.data.kind === 'kudir' ? kudir.value.length : operations.value.length))
</script>

<template>
  <Card v-if="data.kind === 'kudir'" flush class="overflow-hidden" data-tax-export-preview="kudir">
    <TaxCardHead :title="t('taxExport.kudirRows')">
      <Button v-if="count > SHOWN && !all" variant="ghost" size="sm" class="shrink-0" data-tax-export-all @click="all = true">{{ t('taxExport.all', { count }) }}</Button>
    </TaxCardHead>
    <p v-if="!kudir.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('taxExport.empty') }}</p>
    <div class="divide-y divide-border px-4">
      <div v-for="row in all ? kudir : kudir.slice(0, SHOWN)" :key="row.number" class="flex items-start justify-between gap-3 py-3">
        <span class="grid min-w-0 gap-0.5">
          <span class="text-sm font-medium tabular-nums">{{ row.number }} · {{ formatDate(row.date) }}</span>
          <span class="text-xs text-muted-foreground">
            {{ row.document ?? t('taxExport.noDocument') }}<template v-if="row.counterparty"> · {{ row.counterparty }}</template>
          </span>
        </span>
        <Money :amount="row.income" currency="rub" class="shrink-0 font-medium" :class="!row.document && 'text-destructive'" />
      </div>
    </div>
  </Card>
  <Card v-if="data.kind === 'kudir'" flush class="overflow-hidden" data-tax-export-quarters>
    <TaxCardHead :title="t('taxExport.kudirTotals')" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="row in quarters" :key="row.key" class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ row.quarter ? t('taxExport.quarter', { quarter: ['I', 'II', 'III', 'IV'][row.quarter - 1] }) : t('taxExport.forYear') }}</span>
        <Money :amount="row.amount" currency="rub" :decimals="0" class="font-medium" />
      </div>
    </div>
  </Card>
  <Card v-else-if="data.kind === 'usn_declaration'" flush class="overflow-hidden" data-tax-export-preview="usn_declaration">
    <TaxCardHead :title="t('taxExport.declarationLines')" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="line in data.declaration" :key="line.code" class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxExport.line', { code: line.code }) }}</span>
        <Money :amount="line.amount" currency="rub" :decimals="0" class="font-medium" />
      </div>
    </div>
  </Card>
  <Card v-else flush class="overflow-hidden" :data-tax-export-preview="data.kind">
    <TaxCardHead :title="t(`taxExport.kind.${data.kind}`)">
      <Button v-if="count > SHOWN && !all" variant="ghost" size="sm" class="shrink-0" data-tax-export-all @click="all = true">{{ t('taxExport.all', { count }) }}</Button>
    </TaxCardHead>
    <p v-if="!operations.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('taxExport.empty') }}</p>
    <div class="divide-y divide-border px-4">
      <div v-for="row in all ? operations : operations.slice(0, SHOWN)" :key="row.id" class="flex items-start justify-between gap-3 py-3">
        <span class="grid min-w-0 gap-0.5">
          <span class="text-sm font-medium">{{ formatDate(row.date) }}<template v-if="row.counterparty"> · {{ row.counterparty }}</template></span>
          <span class="truncate text-xs text-muted-foreground">{{ row.comment || row.category }}</span>
        </span>
        <Money :amount="row.amount" currency="rub" class="shrink-0 font-medium" colored />
      </div>
    </div>
  </Card>
</template>
