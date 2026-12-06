<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, ListFilter } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { categoryIcon } from '@/shared/lib/category-icons'
import { pluralForm } from '@/shared/lib/format'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'
import { SectionState } from '@/shared/ui/section-state'
import { interactiveVariants } from '@/shared/ui/interactive'

import { CATEGORY_PLACES } from '../../lib/category-view'
import type { CategoryView } from '../../model/use-category-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Где» (board 475463): the places the category's month was spent at — the other side of its payments — the biggest
 * first, how many times and how much; a place opens its operations. «6 мест ›» opens them all.
 */
const props = defineProps<{ view: CategoryView }>()
const { t, locale } = useI18n()

const places = computed(() => props.view.places.value)
const icon = computed(() => categoryIcon(props.view.category.value))
const all = computed(() => ({ name: 'money-operations', query: txFilterToQuery(props.view.filter.value) }))
const placeLink = (label: string) => ({ name: 'money-operations', query: txFilterToQuery({ ...props.view.filter.value, text: label }) })
const router = useRouter()
const openAction = useOpenAction()
const copyAmount = useCopyAmountAction()
/** A right click (a long press on touch) on a place: its operations, all the category's, the sum. */
const actionsOf = (place: { label: string; amount: string | number }) => () => [
  openAction(() => void router.push(placeLink(place.label))),
  { id: 'all', label: t('budgetCategory.allOperations'), icon: ListFilter, run: () => void router.push(all.value) },
  copyAmount(place.amount, { currency: props.view.spentCurrency.value, decimals: 0 }),
]
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="category-places" data-category-places>
    <BudgetCardHeader
      :title="t('budgetCategory.where')"
      :link="t(`budgetCategory.places.${pluralForm(places.length, locale)}`, { count: places.length })"
      :to="all"
    />
    <SectionState
      :loading="props.view.operations.isPending.value"
      :error="props.view.operations.error.value"
      :empty="!places.length"
      :empty-title="t('budgetCategory.noPlaces')"
      :rows="CATEGORY_PLACES"
      compact
      @retry="props.view.operations.refetch()"
    >
      <div class="divide-y divide-border">
        <RowMenu
          v-for="place in places.slice(0, CATEGORY_PLACES)"
          :key="place.label"
          :actions="actionsOf(place)"
          :sheet="{ title: place.label }"
        >
        <RouterLink
          :to="placeLink(place.label)"
          class="flex items-center gap-2 px-4" :class="interactiveVariants({ kind: 'row' })"
          data-category-place
        >
          <ListRow
            class="min-w-0 flex-1"
            size="large"
            :icon="icon"
            :title="place.label"
            :subtitle="t(`budgetCategory.times.${pluralForm(place.count, locale)}`, { count: place.count })"
          >
            <template #value><Money :amount="place.amount" :currency="props.view.spentCurrency.value" :decimals="0" /></template>
          </ListRow>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </RouterLink>
        </RowMenu>
      </div>
    </SectionState>
  </Card>
</template>
