<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { BudgetPage } from '../../model/use-budget-page'
import { type CurrencyBlock, currencyKey } from '../../model/use-currency-block'
import CurrencyRow from './CurrencyRow.vue'

/**
 * Q7, «По валютам»: the money held now per currency, ≈ in the budget currency, with its share of the total — the
 * biggest first; a currency without a rate shows only its amount and stays out of the total. The switch reads only
 * the everyday accounts or all of them; under the list, the shown month's spending by the currency it was paid in.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; block: CurrencyBlock }>()
const { t } = useI18n()

const SCOPES = ['all', 'everyday'] as const
const data = computed(() => props.block.data.value)
const scope = computed(() => (props.block.everydayOnly.value ? 'everyday' : 'all'))
const setScope = (value: unknown) => {
  if (value === 'all' || value === 'everyday') props.block.everydayOnly.value = value === 'everyday'
}
const expanded = ref<string[]>([])
const toggle = (code: string) => {
  expanded.value = expanded.value.includes(code) ? expanded.value.filter((entry) => entry !== code) : [...expanded.value, code]
}
const spent = computed(() => props.flow.spent_native.filter((entry) => Number(entry.amount) !== 0))
</script>

<template>
  <Card class="grid min-w-0 gap-3" data-month-currencies data-tour="month-currencies">
    <div class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 class="text-sm font-semibold tracking-wide uppercase" data-currencies-title>{{ t('monthBudget.currencies.title') }}</h2>
      <i18n-t v-if="data" keypath="monthBudget.currencies.total" tag="p" class="text-sm text-muted-foreground tabular-nums" data-currencies-total>
        <template #total><Money class="font-medium text-foreground" :amount="data.total" :currency="data.currency" :decimals="0" /></template>
      </i18n-t>
    </div>
    <ToggleGroup
      type="single"
      variant="chip"
      :spacing="2"
      class="flex-wrap justify-start"
      :aria-label="t('monthBudget.currencies.scope')"
      :model-value="scope"
      data-currencies-scope
      @update:model-value="setScope"
    >
      <ToggleGroupItem v-for="kind in SCOPES" :key="kind" :value="kind" class="px-4 text-sm" :data-currencies-scope-chip="kind">
        {{ t(`monthBudget.currencies.${kind}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <Skeleton v-if="!data" class="h-24 w-full rounded-md" />
    <p v-else-if="!data.rows.length" class="text-sm text-muted-foreground" data-currencies-empty>{{ t('monthBudget.currencies.empty') }}</p>
    <ul v-else class="divide-y divide-border overflow-hidden rounded-md border border-border" data-currencies-rows>
      <CurrencyRow
        v-for="row in data.rows"
        :key="row.currency"
        :row="row"
        :currency="data.currency"
        :selected="props.page.selected.value === currencyKey(row.currency)"
        :expanded="expanded.includes(row.currency)"
        @pick="props.page.pick(currencyKey(row.currency))"
        @toggle="toggle(row.currency)"
      />
    </ul>
    <p v-if="spent.length" class="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm text-muted-foreground tabular-nums" data-currencies-spent>
      <span>{{ t('monthBudget.currencies.spent') }}</span>
      <template v-for="(entry, index) in spent" :key="entry.currency">
        <span v-if="index" aria-hidden="true">·</span>
        <Money class="text-foreground" :amount="entry.amount" :currency="entry.currency.toLowerCase()" :decimals="0" :data-currencies-spent-item="entry.currency.toLowerCase()" />
      </template>
    </p>
  </Card>
</template>
