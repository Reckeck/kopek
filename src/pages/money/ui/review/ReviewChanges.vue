<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatPct } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Delta } from '@/shared/ui/delta'
import { SectionState } from '@/shared/ui/section-state'

import { reviewChanges } from '../../lib/review-changes'
import { previousLabel } from '../../lib/review-period'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/**
 * R5 «Что изменилось к …»: the categories whose spending moved most against the previous period, «было → стало» and
 * the change (`lib/review-changes.ts`, at most `CHANGES_LIMIT`); a row opens its category in the page's panel. Hidden
 * when the previous period spent nothing.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const categories = useCategories()
const to = computed(() => previousLabel(props.screen.month.value, props.screen.period.value, t))
const queries = computed(() => [props.screen.queries.categories, props.screen.queries.previousCategories])
const loading = computed(() => queries.value.some((query) => query.isPending.value))
const error = computed(() => queries.value.find((query) => query.error.value)?.error.value ?? null)
const changes = computed(() => reviewChanges(props.screen.periodCategories.value, props.screen.previousCategories.value))
const currency = computed(() => props.screen.periodCategories.value?.meta.currency ?? '')
const pickedKey = computed(() => {
  const pick = props.screen.panel.selection.value
  return pick?.kind === 'category' ? pick.key : null
})
const retry = () => {
  for (const query of queries.value) void query.refetch()
}
</script>

<template>
  <BudgetBlock v-if="loading || error || changes" :title="t('budgetReview.changes.title', { to })" data-review-changes data-tour="review-changes">
    <SectionState
      :loading="loading"
      :error="error"
      :empty="changes?.length === 0"
      :empty-title="t('budgetReview.mid.changes.none')"
      skeleton="list"
      :rows="4"
      compact
      @retry="retry"
    >
      <ul class="grid min-w-0 divide-y divide-border" data-changes-list>
        <li v-for="change in changes ?? []" :key="change.key" :data-change-row="change.key">
          <Button
            variant="row"
            :class="[
              'grid h-auto min-h-10 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-md px-0 py-1.5 text-left text-sm font-normal whitespace-normal',
              change.key === pickedKey && 'bg-accent',
            ]"
            :aria-pressed="change.key === pickedKey"
            data-change-pick
            @click="props.screen.pickCategory(change.key)"
          >
            <span class="truncate">{{ categoryKeyLabel(change.key, categories.data.value, t) }}</span>
            <span v-if="change.deltaPct === null" class="text-right text-xs text-muted-foreground" data-change-delta>
              {{ t('budgetReview.mid.changes.new') }}
            </span>
            <Delta v-else class="text-right" :value="change.delta" :text="formatPct(Math.abs(change.deltaPct), { decimals: 0 })" inverse data-change-delta />
            <span class="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground tabular-nums" data-change-was-now>
              <Money :amount="change.was" :currency="currency" :decimals="0" />
              <span aria-hidden="true">→</span>
              <span class="sr-only">{{ t('budgetReview.mid.changes.now') }}</span>
              <Money class="text-foreground" :amount="change.now" :currency="currency" :decimals="0" />
            </span>
          </Button>
        </li>
      </ul>
    </SectionState>
  </BudgetBlock>
</template>
