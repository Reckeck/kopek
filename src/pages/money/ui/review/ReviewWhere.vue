<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatPct } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import { type WhereShare, whereShares } from '../../lib/review-where'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/**
 * R4 «Куда уходит»: the period's spending shared out by category on one bar and in a list under it — the biggest five
 * and «Прочее» (`lib/review-where.ts`); a category's row opens it in the page's panel (`screen.pickCategory`). A period
 * that spent nothing hides the block.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const categories = useCategories()
const query = computed(() => props.screen.queries.categories)
const report = computed(() => props.screen.periodCategories.value)
const shares = computed(() => whereShares(report.value))
const currency = computed(() => report.value?.meta.currency ?? '')
const pickedKey = computed(() => {
  const pick = props.screen.panel.selection.value
  return pick?.kind === 'category' ? pick.key : null
})
const nameOf = (share: WhereShare) =>
  share.key === null ? t('budgetReview.mid.where.other') : categoryKeyLabel(share.key, categories.data.value, t)
/** A part's colour, by its place: the five chart tokens, «Прочее» muted. */
const FILL = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5']
const fillOf = (share: WhereShare, index: number) => (share.key === null ? 'bg-muted-foreground/40' : FILL[index % FILL.length])
const ROW = 'grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 text-sm'
const PICK = 'h-auto w-full rounded-md px-0 text-left font-normal whitespace-normal'
const pickAttrs = (key: string) => ({
  variant: 'row',
  class: key === pickedKey.value && 'bg-accent',
  'aria-pressed': key === pickedKey.value,
  'data-where-pick': '',
  onClick: () => props.screen.pickCategory(key),
})
</script>

<template>
  <BudgetBlock v-if="query.isPending.value || query.error.value || shares" :title="t('budgetReview.where.title')" data-review-where data-tour="review-where">
    <SectionState :loading="query.isPending.value" :error="query.error.value" skeleton="list" :rows="4" compact @retry="query.refetch()">
      <div v-if="shares" class="grid min-w-0 gap-3">
        <div class="flex h-3.5 min-w-0 gap-0.5 overflow-hidden rounded-full" aria-hidden="true" data-where-bar>
          <span
            v-for="(share, index) in shares"
            :key="share.key ?? 'other'"
            class="block h-full min-w-1"
            :class="fillOf(share, index)"
            :style="{ flex: `${share.total} 1 0` }"
          />
        </div>
        <ul class="grid min-w-0" data-where-list>
          <li v-for="(share, index) in shares" :key="share.key ?? 'other'" :data-where-row="share.key ?? 'other'">
            <component
              :is="share.key === null ? 'div' : Button"
              v-bind="share.key === null ? {} : pickAttrs(share.key)"
              :class="[ROW, 'min-h-10 py-1.5', share.key !== null && PICK]"
            >
              <span class="size-2.5 rounded-xs" :class="fillOf(share, index)" aria-hidden="true" />
              <span class="truncate">{{ nameOf(share) }}</span>
              <span class="text-right text-muted-foreground tabular-nums">{{ formatPct(share.pct, { decimals: 0 }) }}</span>
              <Money class="text-right" :amount="share.total" :currency="currency" :decimals="0" />
            </component>
          </li>
        </ul>
      </div>
    </SectionState>
  </BudgetBlock>
</template>
