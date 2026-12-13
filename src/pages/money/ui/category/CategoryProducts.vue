<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, ShoppingBasket } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { useProductsSpending } from '@/entities/product'
import { decimalCmp } from '@/shared/lib/decimal'
import { entityLocation } from '@/shared/lib/entity-link'
import { pluralForm } from '@/shared/lib/format'
import { useReportBasisStore } from '@/shared/store'
import { Card } from '@/shared/ui/card'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import type { CategoryView } from '../../model/use-category-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/** Rows of the block at most: the biggest products of the month. */
const ROWS = 8

/**
 * «Товары» of a category's month (purchase-items W2.4): what the lines of its purchases add up to per product, in the
 * budget's currency and basis — how many times, the average price, the total, the biggest first — and «без товаров» for
 * the part no line names. The lines never change the limit or the total. A product opens its page.
 */
const props = defineProps<{ view: CategoryView }>()
const { t, locale } = useI18n()
const route = useRoute()
const reading = useReportBasisStore()
const spending = useProductsSpending(() =>
  props.view.category.value
    ? { category_id: props.view.category.value, month: props.view.month, basis: reading.basis }
    : null,
)
const data = computed(() => spending.data.value ?? null)
const rows = computed(() => (data.value?.products ?? []).slice(0, ROWS))
const rest = computed(() =>
  data.value && rows.value.length && decimalCmp(data.value.without_items, '0') === 1 ? data.value.without_items : null,
)
const currency = computed(() => data.value?.currency ?? '')
const times = (count: number) => t(`budgetCategory.times.${pluralForm(count, locale.value)}`, { count })
const productLink = (id: string) => entityLocation({ kind: 'product', id }, route.query)
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="category-products" data-category-products>
    <BudgetCardHeader :title="t('product.budget.title')" />
    <SectionState
      :loading="spending.isPending.value"
      :error="spending.error.value"
      :empty="!rows.length"
      :empty-icon="ShoppingBasket"
      :empty-title="t('product.budget.emptyTitle')"
      :empty-description="t('product.budget.emptyHint')"
      :rows="3"
      compact
      @retry="spending.refetch()"
    >
      <div class="divide-y divide-border">
        <template v-for="row in rows" :key="row.product_id ?? `title:${row.name}`">
          <RouterLink
            v-if="row.product_id"
            :to="productLink(row.product_id)"
            class="flex items-center gap-2 px-4"
            :class="interactiveVariants({ kind: 'row' })"
            data-category-product
          >
            <ListRow class="min-w-0 flex-1" :title="row.name" data-category-product-row>
              <template #subtitle>
                {{ times(row.count) }} · {{ t('product.budget.average') }} <Money :amount="row.average_price" :currency="currency" />
              </template>
              <template #value><Money :amount="row.total" :currency="currency" /></template>
            </ListRow>
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </RouterLink>
          <div v-else class="flex items-center gap-2 px-4 pr-10" data-category-product>
            <ListRow class="min-w-0 flex-1" :title="row.name || t('product.budget.unnamed')">
              <template #subtitle>
                {{ times(row.count) }} · {{ t('product.budget.average') }} <Money :amount="row.average_price" :currency="currency" />
              </template>
              <template #value><Money :amount="row.total" :currency="currency" /></template>
            </ListRow>
          </div>
        </template>
        <div v-if="rest" class="flex items-center gap-2 px-4 pr-10" data-category-products-rest>
          <ListRow class="min-w-0 flex-1" :title="t('product.budget.withoutItems')">
            <template #value><Money :amount="rest" :currency="currency" /></template>
          </ListRow>
        </div>
      </div>
    </SectionState>
  </Card>
</template>
