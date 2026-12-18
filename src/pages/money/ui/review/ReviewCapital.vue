<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { MetricTile } from '@/shared/ui/metric-tile'
import { SectionState } from '@/shared/ui/section-state'

import { capitalFigures } from '../../lib/review-capital'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'
import ReviewCapitalTaxes from './ReviewCapitalTaxes.vue'

/**
 * R8 «Капитал и налоги»: the capital at the start of the period and at its end — now, while the period runs — with
 * the change (`screen.queries.capital`); the taxes paid and due under it for an entrepreneur.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const query = computed(() => props.screen.queries.capital)
const figures = computed(() => (query.value.data.value ? capitalFigures(query.value.data.value) : null))
const running = computed(() => props.screen.range.value.to >= props.screen.now)
const dayOf = (day: string) => formatDayMonthShort(`${day}T12:00:00`)
const endLabel = computed(() =>
  running.value
    ? t('budgetReview.bottom.capital.now')
    : t('budgetReview.bottom.capital.at', { date: dayOf(props.screen.range.value.lastDay) }),
)
</script>

<template>
  <BudgetBlock :title="t('budgetReview.capital.title')" data-review-capital data-tour="review-capital">
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      skeleton="figure"
      compact
      @retry="query.refetch()"
    >
      <div v-if="figures" class="grid grid-cols-2 gap-x-2 gap-y-4" data-review-capital-figures>
        <MetricTile
          :label="t('budgetReview.bottom.capital.at', { date: dayOf(props.screen.range.value.firstDay) })"
          data-review-capital-start
        >
          <Money :amount="figures.start" :currency="figures.currency" :decimals="0" />
        </MetricTile>
        <MetricTile :label="endLabel" :delta-pct="figures.pct" data-review-capital-end>
          <Money :amount="figures.end" :currency="figures.currency" :decimals="0" />
          <template #delta>
            <Money class="me-1" :amount="figures.change" :currency="figures.currency" :decimals="0" colored />
          </template>
        </MetricTile>
        <ReviewCapitalTaxes :screen="props.screen" />
      </div>
    </SectionState>
  </BudgetBlock>
</template>
