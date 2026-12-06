<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { lastDay } from '@/shared/lib/drill'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { interactiveVariants } from '@/shared/ui/interactive'
import { cn } from '@/shared/lib/utils'
import type { WhereScreen } from '../../model/use-where-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import SubcategoryLines from '../SubcategoryLines.vue'
import WhereCategoryHead from './WhereCategoryHead.vue'

/**
 * «Куда ушли деньги» (boards 524274, 524802): the month's categories biggest first with a bar each, over a limit in
 * red with «+1 800 ₽»; a parent's row folds its subcategories in and out, a category without them opens its operations.
 * «Свернуть ›» folds every branch. A muted line says when the categories add up to more than the month's spending.
 */
const props = defineProps<{ screen: WhereScreen }>()
const { t } = useI18n()
const categories = useCategories()

const rows = computed(() => props.screen.categories.value)
const currency = computed(() => props.screen.tree.data.value?.meta.currency)
const biggest = computed(() => Math.max(1, ...rows.value.map((row) => row.amount)))
const folded = ref(new Set<string>())
const anyOpen = computed(() => rows.value.some((row) => row.tree && !folded.value.has(row.key)))
function toggle(key: string) {
  const next = new Set(folded.value)
  if (!next.delete(key)) next.add(key)
  folded.value = next
}
function toggleAll() {
  folded.value = anyOpen.value ? new Set(rows.value.filter((row) => row.tree).map((row) => row.key)) : new Set()
}
const router = useRouter()
/** A parent's row folds its branch; a category without subcategories opens its operations of the month. */
function open(row: { key: string; tree: unknown }) {
  if (row.tree) toggle(row.key)
  else void router.push(operations(row.key))
}
const name = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const operations = (key: string) => ({
  name: 'money-operations',
  query: txFilterToQuery(emptyTxFilter({ from: `${props.screen.month.value}-01`, to: lastDay(props.screen.month.value), category: key })),
})
const headOf = (row: { key: string; amount: number }) => ({
  category: row.key,
  name: name(row.key),
  amount: row.amount,
  over: props.screen.overOf(row.key),
  bar: (row.amount / biggest.value) * 100,
  currency: currency.value,
})
const ROW = cn(
  interactiveVariants({ kind: 'row', bleed: true }),
  'flex h-auto min-w-0 items-start justify-start gap-3 py-1 text-left font-normal whitespace-normal',
)
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="where-categories" data-where-categories>
    <BudgetCardHeader
      :title="t('subcatBudget.whereTitle')"
      :link="anyOpen ? t('subcatBudget.foldAll') : t('subcatBudget.unfoldAll')"
      data-where-fold-all
      @action="toggleAll"
    />
    <SectionState
      :loading="props.screen.tree.report.isPending.value"
      :error="props.screen.tree.report.error.value"
      :empty="!rows.length"
      :empty-title="t('subcatBudget.whereEmpty')"
      :rows="5"
      compact
      @retry="props.screen.tree.report.refetch()"
    >
      <div class="grid gap-1 px-4 pb-4">
        <div v-for="row in rows" :key="row.key" class="grid gap-1" :data-where-category="row.key">
          <Button
            variant="row"
            :class="ROW"
            :aria-expanded="row.tree ? !folded.has(row.key) : undefined"
            data-where-category-open
            @click="open(row)"
          >
            <WhereCategoryHead v-bind="headOf(row)" />
          </Button>
          <SubcategoryLines
            v-if="row.tree && !folded.has(row.key)"
            :tree="row.tree"
            :currency="currency"
            :month="props.screen.month.value"
            mode="where"
          />
        </div>
        <p v-if="props.screen.overlap.value" class="pt-2 text-xs text-muted-foreground" data-where-overlap>
          {{ t('subcatBudget.overlap') }}
        </p>
      </div>
    </SectionState>
  </Card>
</template>
