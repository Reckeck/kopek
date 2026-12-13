<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { BasisSwitch } from '@/features/basis-switch'
import { OverspendDialog } from '@/features/budget-edit'
import { useIsPhone } from '@/shared/lib/phone'
import { currentMonth } from '@/shared/lib/period'
import { PageColumn } from '@/shared/ui/page-container'
import { CryptoOpPanelHost } from '@/widgets/crypto-operations'
import { TxCardHost } from '@/widgets/tx-card'

import { monthFromQuery } from './lib/budget-month'
import { useCategoryView } from './model/use-category-view'
import { useOverspend } from './model/use-overspend'
import CategoryActions from './ui/category/CategoryActions.vue'
import CategoryHero from './ui/category/CategoryHero.vue'
import CategoryLimit from './ui/category/CategoryLimit.vue'
import CategoryMonths from './ui/category/CategoryMonths.vue'
import CategoryOperations from './ui/category/CategoryOperations.vue'
import CategoryPlaces from './ui/category/CategoryPlaces.vue'
import CategoryProducts from './ui/category/CategoryProducts.vue'
import CategorySubcategories from './ui/category/CategorySubcategories.vue'
import { LimitsSheet } from '@/widgets/budget-sheets'

/**
 * A category's month (phone 475463, desktop 476072), from a category row of the Budget: the burn-up against the
 * limit, the actions, the last six months, where it was spent and its operations. The desktop reads one column (owner,
 * 27.11): hero → limit → operations → «Товары» (purchase-items W2.4) → subcategories → months → actions. «Изменить лимит» opens the limits
 * sheet on this category, «Перенести из другой» the overspend sheet (board 475736), which lands on the Budget with its toast.
 * A row of a closed month carries `?month=`: the screen shows that month, and an overspend there is history, not moved.
 */
const route = useRoute()
const router = useRouter()
const isPhone = useIsPhone()
const view = useCategoryView(() => String(route.params.key ?? ''), monthFromQuery(route.query.month))
const editOpen = ref(false)
const moveOpen = ref(false)
const overspend = useOverspend(view, moveOpen)
const over = computed(() => !view.isPast && view.over.value > 0 && overspend.target.value !== null)
/** A parent's month lists its subcategories (board 524515). */
const hasChildren = computed(() => view.children.value.length > 0)
const moved = () => void router.push({ name: 'money' })
</script>

<template>
  <div v-if="isPhone" class="grid grid-cols-1 gap-4" data-money-category>
    <BasisSwitch />
    <CategoryHero :view="view" />
    <CategoryActions :over="over" @edit="editOpen = true" @move="moveOpen = true" />
    <CategorySubcategories v-if="hasChildren" :view="view" />
    <CategoryMonths :view="view" />
    <CategoryPlaces :view="view" />
    <CategoryProducts :view="view" />
    <CategoryOperations :view="view" />
  </div>
  <PageColumn v-else data-money-category>
    <BasisSwitch />
    <CategoryHero :view="view" />
    <CategoryLimit :view="view" @edit="editOpen = true" />
    <CategoryOperations :view="view" />
    <CategoryProducts :view="view" />
    <CategorySubcategories v-if="hasChildren" :view="view" />
    <CategoryMonths :view="view" />
    <CategoryActions :over="over" @edit="editOpen = true" @move="moveOpen = true" />
    <template #panel><TxCardHost><CryptoOpPanelHost /></TxCardHost></template>
  </PageColumn>
  <LimitsSheet v-model:open="editOpen" :month="currentMonth()" :focus-category-id="view.category.value" />
  <OverspendDialog
    v-if="overspend.target.value"
    v-model:open="moveOpen"
    :target="overspend.target.value"
    :candidates="overspend.candidates.value"
    :days-left="overspend.daysLeft.value"
    :left="overspend.left.value"
    :free="overspend.free.value"
    :pool-currency="overspend.poolCurrency.value"
    :carry="view.carry.value"
    @done="moved"
  />
</template>
