<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

import { type WhereKind, whereShares } from '../../lib/budget-page'
import type { BudgetPage } from '../../model/use-budget-page'
import BudgetBlock from './BudgetBlock.vue'

/**
 * «Куда ушли {income}»: one strip and a row for each way the income went — spent, put aside, invested, lent, lost on
 * exchanges, left on the accounts. The rows add up to the income; when the outflows exceed it the strip is the outflows
 * and the rest is «taken from earlier balances». The flow report has the detail.
 */
const props = defineProps<{ page: BudgetPage; overview: BudgetOverview }>()
const { t } = useI18n()

const income = computed(() => props.overview.where.income)
const currency = computed(() => props.overview.currency)
const flowTo = computed(() => ({ name: 'money-reports', params: { kind: 'flow' }, query: props.page.shown.query.value }))
const movedTo = computed(() => ({ name: 'money-where', query: props.page.shown.query.value }))
const shares = computed(() =>
  whereShares(props.overview.where).filter((row) => row.value !== 0 || row.kind === 'spent' || row.kind === 'left'),
)
const SWATCH: Record<WhereKind, string> = {
  from_previous: 'bg-muted',
  spent: 'bg-foreground/80',
  put_aside: 'bg-success',
  invested: 'bg-muted-foreground/60',
  lent: 'bg-warning',
  exchange_losses: 'bg-destructive',
  left: 'bg-border',
}
</script>

<template>
  <BudgetBlock :title="t('budgetPage.where.strip')" data-budget-where data-tour="budget-where">
    <template #title>
      <i18n-t keypath="budgetPage.where.title" tag="span">
        <template #amount><Money :amount="income" :currency="currency" :decimals="0" /></template>
      </i18n-t>
    </template>
    <template #action>
      <RouterLink :to="flowTo" :class="[TEXT_LINK_UNDERLINE, 'text-sm']" data-where-report>
        {{ t('budgetPage.where.report') }}
      </RouterLink>
    </template>
    <div class="flex h-3 w-full overflow-hidden rounded-full bg-muted" role="img" :aria-label="t('budgetPage.where.strip')">
      <div v-for="share in shares.filter((entry) => entry.segment)" :key="share.kind" :class="SWATCH[share.kind]" :style="{ width: `${Math.min(share.pct, 100)}%` }" />
    </div>
    <ul class="grid gap-1.5">
      <li v-for="share in shares" :key="share.kind" class="flex items-center justify-between gap-3 text-sm" :data-where-row="share.kind">
        <span class="flex min-w-0 items-center gap-2 text-muted-foreground">
          <span class="size-2.5 shrink-0 rounded-sm" :class="SWATCH[share.kind]" aria-hidden="true" />
          {{ t(`budgetPage.where.${share.kind}`) }}
        </span>
        <span class="shrink-0 font-medium">
          <Money :amount="share.value" :currency="currency" :decimals="0" />
          <span v-if="share.pct >= 1" class="font-normal text-muted-foreground"> · {{ Math.round(share.pct) }} %</span>
        </span>
      </li>
    </ul>
    <RouterLink :to="movedTo" :class="[TEXT_LINK_UNDERLINE, 'justify-self-start text-xs']" data-where-details>
      {{ t('budgetPage.where.moved') }}
    </RouterLink>
  </BudgetBlock>
</template>
