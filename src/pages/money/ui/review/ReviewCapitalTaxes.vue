<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { MetricTile } from '@/shared/ui/metric-tile'

import { taxDue } from '../../lib/review-capital'
import type { ReviewScreen } from '../../model/use-review'

/**
 * The taxes of R8, only for an entrepreneur: «Уплачено» over the period (`get_taxes_paid`), «К уплате» — the unpaid
 * rest of the nearest deadline from the period's first day on, with its date (the tax board's deadlines). The link
 * under them is the Budget's way to «Налоги» (it was the taxes entry on the old Budget page).
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const on = computed(() => props.screen.queries.entrepreneur.value)
const paid = computed(() => props.screen.queries.taxesPaid.data.value ?? null)
const due = computed(() =>
  taxDue(props.screen.queries.taxBoard.data.value?.deadlines ?? [], props.screen.range.value.firstDay),
)
</script>

<template>
  <template v-if="on">
    <MetricTile v-if="paid" :label="t('budgetReview.bottom.taxes.paid')" data-review-taxes-paid>
      <Money :amount="paid.total" :currency="paid.currency" :decimals="0" />
    </MetricTile>
    <MetricTile
      v-if="due"
      :label="t('budgetReview.bottom.taxes.due')"
      :base-label="t('budgetReview.bottom.taxes.until', { date: formatDayMonthShort(`${due.date}T12:00:00`) })"
      data-review-taxes-due
    >
      <Money class="text-warning" :amount="due.amount" currency="rub" :decimals="0" />
    </MetricTile>
    <p v-if="paid?.missing_rates.length" class="col-span-full text-xs text-muted-foreground" data-review-taxes-no-rate>
      {{ t('budgetReview.bottom.taxes.noRate', { currencies: paid.missing_rates.join(', ') }) }}
    </p>
    <Button variant="link" size="sm" class="col-span-full h-auto justify-self-start p-0" as-child>
      <RouterLink :to="{ name: 'money-taxes' }" data-review-taxes-board>{{ t('budgetReview.bottom.taxes.board') }}</RouterLink>
    </Button>
  </template>
</template>
