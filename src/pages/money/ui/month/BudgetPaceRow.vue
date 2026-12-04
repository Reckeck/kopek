<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Pencil } from 'lucide-vue-next'

import { LimitBar } from '@/widgets/budget-sheets'
import { Money } from '@/entities/currency'
import { budgetEntity } from '@/shared/lib/entity-link'
import { Button } from '@/shared/ui/button'
import { Interactive } from '@/shared/ui/interactive'
import { EntityMenu } from '@/shared/ui/entity-menu'

import type { SubcategoryTree } from '../../lib/subcategory-view'
import SubcategoryLines from '../SubcategoryLines.vue'

/** A category against its limit (boards 439638, 439319): name, spent «из» limit, the pace bar, what is left or over.
 * `pace` is the month's tick (`monthElapsed`), one for the whole screen; `month` a closed month the row's link carries.
 * A parent with subcategories (board 523846) folds them out under a chevron: `tree` of `treeMonth`.
 * `editable` (the running month of the one Budget page, Q36): a pencil beside the limit opens its editor (`edit`). */
const props = defineProps<{
  budget: Budget
  status: BudgetStatus | null
  name: string
  pace: number
  month?: string
  tree?: SubcategoryTree | null
  treeMonth?: string
  treeCurrency?: string
  editable?: boolean
}>()
const emit = defineEmits<{ edit: [] }>()
const unfolded = ref(true)
const { t } = useI18n()
const router = useRouter()

const spentNumber = computed(() => Number(props.status?.spent ?? 0))
const limitNumber = computed(() => Number(props.budget.limit))
const remaining = computed(() => Number(props.status?.remaining ?? props.budget.limit))
/** A category's row opens its month (board 475463); a wallet's limit has no such screen. */
const category = computed(() => {
  const target = props.budget.target
  return typeof target === 'object' && 'category' in target ? target.category : null
})
const monthOf = computed<RouteLocationRaw | null>(() =>
  category.value ? { name: 'money-category', params: { key: category.value }, query: props.month ? { month: props.month } : {} } : null,
)
/** The right click: the limit's card actions; «Открыть» leads where the row does — its category's month. */
const openMonth = computed(() => {
  const to = monthOf.value
  return to ? () => void router.push(to) : undefined
})
</script>

<template>
  <div>
  <EntityMenu :target="budgetEntity(props.budget)" :title="props.name" :open="openMonth">
  <div class="relative grid gap-2 px-4 py-3" :data-focus-row="props.budget.id" data-budget-row>
    <Interactive v-if="category" as-child kind="overlay">
      <RouterLink :to="monthOf ?? {}" :aria-label="props.name" data-budget-row-open />
    </Interactive>
    <div class="pointer-events-none relative flex items-baseline gap-2">
      <p class="min-w-0 flex-1 truncate text-base font-medium">{{ props.name }}</p>
      <Money class="shrink-0 text-base font-medium" :amount="props.status?.spent ?? '0'" :currency="props.budget.currency" :decimals="0" />
      <span class="shrink-0 text-sm text-muted-foreground tabular-nums">
        {{ t('budgetScreen.of') }} <Money :amount="props.budget.limit" :currency="props.budget.currency" :decimals="0" />
      </span>
      <Button
        v-if="props.editable"
        variant="ghost"
        size="icon-sm"
        class="pointer-events-auto relative z-10 -my-1.5 shrink-0 self-center rounded-full"
        :aria-label="t('budget.edit')"
        data-budget-edit
        @click="emit('edit')"
      >
        <Pencil class="size-4" />
      </Button>
      <Button
        v-if="props.tree"
        variant="ghost"
        size="icon-sm"
        class="pointer-events-auto relative z-10 -my-1.5 shrink-0 self-center rounded-full"
        :aria-label="t(unfolded ? 'subcatBudget.fold' : 'subcatBudget.unfold')"
        :aria-expanded="unfolded"
        data-subcategory-toggle
        @click="unfolded = !unfolded"
      >
        <ChevronDown class="size-4 transition-transform" :class="unfolded && 'rotate-180'" />
      </Button>
    </div>
    <LimitBar class="pointer-events-none relative" :spent="spentNumber" :limit="limitNumber" :warn="props.budget.warn" :pace="props.pace" :label="props.name" />
    <p class="pointer-events-none relative text-xs tabular-nums" :class="remaining < 0 ? 'text-destructive' : 'text-muted-foreground'">
      <i18n-t v-if="remaining < 0" keypath="limitBar.overBy" data-limit-over-text>
        <template #amount><Money :amount="String(Math.abs(remaining))" :currency="props.budget.currency" :decimals="0" /></template>
      </i18n-t>
      <template v-else>
        {{ t('budgetScreen.left') }} <Money :amount="String(remaining)" :currency="props.budget.currency" :decimals="0" />
      </template>
    </p>
  </div>
  </EntityMenu>
  <div v-if="props.tree && unfolded" class="px-4 pb-3">
    <SubcategoryLines :tree="props.tree" :currency="props.treeCurrency" :month="props.treeMonth ?? props.month ?? ''" mode="budget" />
  </div>
  </div>
</template>
