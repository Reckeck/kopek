<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChartPie, ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { drillTo, localDay } from '@/shared/lib/drill'
import { useIsPhone } from '@/shared/lib/phone'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Interactive } from '@/shared/ui/interactive'

/**
 * A row of «Лимиты на месяц» (boards 439865): the category, what is spent with the way to those operations, the limit.
 * The whole row opens the limit's editor (`edit`); the spent sum stays a link of its own above it. A phone (board 528012)
 * says only what is spent: the hint about editing in place does not fit its row.
 */
const props = defineProps<{ budget: Budget; status: BudgetStatus | null; name: string }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()
const categories = useCategories()

/** A parent's limit covers its subcategories (spec «Subcategories»): the row says so. */
const covers = computed(() => {
  const target = props.budget.target
  const key = typeof target === 'object' && 'category' in target ? target.category : null
  return Boolean(key && categories.data.value?.some((entry) => entry.parent === key && !entry.archived))
})

/** The operations the spent figure is made of: the budget's period, category or wallets. */
const spentLink = computed(() => {
  if (!props.status) return null
  const target = props.budget.target
  return drillTo({
    from: localDay(props.status.period_start),
    to: localDay(props.status.period_end, true),
    kinds: ['payment'],
    category: typeof target === 'object' && 'category' in target ? target.category : undefined,
    storeIds: typeof target === 'object' && 'store' in target ? target.store.store_ids : undefined,
  })
})
</script>

<template>
  <div class="relative flex items-center gap-3 px-4 py-2.5" :data-focus-row="props.budget.id" data-budget-row>
    <Interactive as="button" type="button" kind="overlay" :aria-label="props.name" data-budget-edit @click="emit('edit')" />
    <IconBadge :icon="ChartPie" size="md" class="pointer-events-none relative" />
    <div class="pointer-events-none relative min-w-0 flex-1">
      <p class="max-w-full truncate text-base font-medium">
        {{ props.name }}
        <span v-if="!props.budget.active" class="text-sm font-normal text-muted-foreground"> · {{ t('budget.paused') }}</span>
      </p>
      <p class="text-sm text-muted-foreground">
        <i18n-t :keypath="isPhone ? 'budgetScreen.spentShort' : 'budgetScreen.spentHint'">
          <template #amount>
            <RouterLink
              v-if="spentLink"
              :to="spentLink"
              class="pointer-events-auto relative z-10 rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              data-tour="budget-spent"
            >
              <Money :amount="props.status?.spent ?? '0'" :currency="props.budget.currency" :decimals="0" />
            </RouterLink>
            <Money v-else amount="0" :currency="props.budget.currency" :decimals="0" />
          </template>
        </i18n-t>
        <span v-if="covers" data-budget-covers> · {{ t('subcatBudget.covers') }}</span>
      </p>
    </div>
    <Money class="pointer-events-none relative shrink-0 text-base font-medium" :amount="props.budget.limit" :currency="props.budget.currency" :decimals="0" />
    <ChevronRight class="pointer-events-none relative size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
  </div>
</template>
