<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { LimitBar, limitBarGeometry } from '@/widgets/budget-sheets'
import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryIcon } from '@/shared/lib/category-icons'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { lastDay } from '@/shared/lib/drill'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { IconBadge } from '@/shared/ui/icon-badge'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { interactiveVariants } from '@/shared/ui/interactive'

import type { SubcategoryLine, SubcategoryTree } from '../lib/subcategory-view'

/**
 * The subcategories of a parent (boards 523846, 524274, 524515), indented under a guide line: each with its sum and
 * either its share of the parent («37 % категории») or its own limit line, then «Без подкатегории» — what is recorded
 * right in the parent. `budget`: a subcategory opens its month, «Без подкатегории» the parent's own operations;
 * `where`: a thin bar per line, and a subcategory opens its operations. A muted line says when the subcategories add
 * up to more than the parent.
 */
const props = defineProps<{ tree: SubcategoryTree; currency?: string; month: string; mode: 'budget' | 'where' }>()
const { t } = useI18n()
const categories = useCategories()

const parentName = computed(() => categoryKeyLabel(props.tree.parent, categories.data.value, t))
const nameOf = (line: SubcategoryLine) =>
  line.key ? categoryKeyLabel(line.key, categories.data.value, t) : t('subcatBudget.direct')
const iconOf = (line: SubcategoryLine) => categoryIcon(line.key || props.tree.parent, props.tree.parent)
const operations = (category: string, exact: boolean): RouteLocationRaw => ({
  name: 'money-operations',
  query: txFilterToQuery(
    emptyTxFilter({
      from: `${props.month}-01`,
      to: lastDay(props.month),
      category,
      ...(exact ? { category_exact: true } : {}),
    }),
  ),
})
const linkOf = (line: SubcategoryLine): RouteLocationRaw => {
  if (!line.key) return operations(props.tree.parent, true)
  if (props.mode === 'where') return operations(line.key, false)
  return { name: 'money-category', params: { key: line.key }, query: { month: props.month } }
}
/** Each line with what its template draws: name, icon, link and the own limit's bar. */
const lines = computed(() =>
  props.tree.lines.map((line) => ({
    ...line,
    name: nameOf(line),
    icon: iconOf(line),
    to: linkOf(line),
    bar: limitBarGeometry(line.own?.spent ?? 0, line.own?.limit ?? 0, true),
    over: line.own ? line.own.spent > line.own.limit : false,
  })),
)
const LINK = `flex min-w-0 gap-3 rounded-md py-2 ${interactiveVariants({ kind: 'row' })}`
</script>

<template>
  <div class="grid gap-1" data-subcategory-lines>
    <div class="ml-5 grid border-l border-border pl-3">
      <RouterLink
        v-for="line in lines"
        :key="line.key || '-'"
        :to="line.to"
        :class="LINK"
        :data-subcategory-line="line.key || 'direct'"
      >
        <IconBadge :icon="line.icon" size="sm" class="mt-0.5 shrink-0" />
        <div class="grid min-w-0 flex-1 gap-1">
          <div class="flex items-baseline gap-2">
            <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ line.name }}</span>
            <Money class="shrink-0 text-sm font-medium" :amount="line.amount" :currency="props.currency" :decimals="0" />
          </div>
          <ProgressBar v-if="props.mode === 'where'" :value="line.share" size="sm" class="opacity-50" />
          <template v-else-if="line.own">
            <LimitBar :spent="line.own.spent" :limit="line.own.limit" warn :label="line.name" />
            <div class="flex items-baseline justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span class="truncate">
                {{ t('subcatBudget.ownLimit') }} <Money :amount="line.own.limit" :currency="line.own.currency" :decimals="0" />
              </span>
              <span
                class="shrink-0"
                :class="line.over ? 'text-destructive' : line.bar.tone === 'warning' && 'text-warning'"
              >
                <i18n-t v-if="line.over" keypath="limitBar.overBy">
                  <template #amount><Money :amount="line.own.spent - line.own.limit" :currency="line.own.currency" :decimals="0" /></template>
                </i18n-t>
                <template v-else>
                  {{ t('budgetScreen.left') }} <Money :amount="line.own.limit - line.own.spent" :currency="line.own.currency" :decimals="0" />
                </template>
              </span>
            </div>
          </template>
          <p v-else class="truncate text-xs text-muted-foreground">
            {{ line.key ? t('subcatBudget.share', { pct: line.share }) : t('subcatBudget.directHint', { name: parentName }) }}
          </p>
        </div>
      </RouterLink>
    </div>
    <p v-if="props.tree.overlap" class="ml-5 pl-3 text-xs text-muted-foreground" data-subcategory-overlap>
      {{ t('subcatBudget.childrenOverlap', { name: parentName }) }}
    </p>
  </div>
</template>
