<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { monthTitle } from '../../lib/month-title'
import type { FlowMonth } from '../../lib/report-flow'

/**
 * The month picked on the «Поток» chart or in its table: where its income went — mandatory, flexible, put aside — and
 * what was not spent; «Открыть месяц» leads to that month's flow with the groups and operations behind the sums.
 */
const props = defineProps<{ month: FlowMonth; currency: string; running: { elapsed: number; total: number } | null }>()
const { t } = useI18n()
const figures = computed(() => [
  { key: 'income', value: props.month.income },
  { key: 'fixed', value: props.month.fixed },
  { key: 'flexible', value: props.month.flexible },
  { key: 'aside', value: props.month.aside },
])
</script>

<template>
  <Card class="grid gap-3" data-report-month :data-month="props.month.month">
    <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p class="min-w-0 text-sm font-medium">
        {{ monthTitle(props.month.month) }}
        <span v-if="props.month.partial && props.running" class="font-normal text-muted-foreground">
          · {{ t('budgetReports.flow.partial', { elapsed: props.running.elapsed, total: props.running.total }) }}
        </span>
      </p>
      <Button as-child variant="outline" size="sm">
        <RouterLink :to="{ name: 'money', query: { month: props.month.month } }" data-report-month-open>{{ t('budgetReports.flow.open') }}</RouterLink>
      </Button>
    </div>
    <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm @2xl:grid-cols-5">
      <div v-for="figure in figures" :key="figure.key" class="grid gap-0.5" :data-month-figure="figure.key">
        <dt class="text-xs text-muted-foreground">{{ t(`budgetReports.flow.col.${figure.key}`) }}</dt>
        <dd class="font-medium tabular-nums"><Money :amount="figure.value" :currency="props.currency" :decimals="0" /></dd>
      </div>
      <div class="grid gap-0.5 max-@2xl:col-span-2" data-month-figure="net">
        <dt class="text-xs text-muted-foreground">{{ t(props.month.net < 0 ? 'budgetReports.flow.col.over' : 'budgetReports.flow.col.net') }}</dt>
        <dd class="font-semibold tabular-nums"><Money :amount="props.month.net" :currency="props.currency" :decimals="0" signed colored /></dd>
      </div>
    </dl>
  </Card>
</template>
