<script setup lang="ts">
// money: plain — the card's title names the sum as text
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, ChevronRight, ListFilter } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { drillTo, lastDay } from '@/shared/lib/drill'
import { formatDayMonth, formatMoney } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'
import { SectionState } from '@/shared/ui/section-state'

import type { WhereScreen } from '../../model/use-where-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Себе · 35 000 ₽» (board 450765): the month's moves to own wallets, biggest first — where to, the day and the note;
 * a move opens the operations of its day, «Операции ›» every transfer of the month.
 */
const props = defineProps<{ screen: WhereScreen }>()
const { t } = useI18n()

const view = computed(() => props.screen.view.value)
const currency = computed(() => props.screen.currency.value)
const title = computed(() =>
  t('budgetWhere.self', { amount: formatMoney(String(view.value?.moved ?? 0), { decimals: 0, currency: currency.value }) }),
)
const all = computed(() => drillTo({ from: `${props.screen.month.value}-01`, to: lastDay(props.screen.month.value), kinds: ['transfer'] }))
const dayOf = (item: WhereItem) => item.at.slice(0, 10)
const router = useRouter()
const openAction = useOpenAction()
const copyAmount = useCopyAmountAction()
/** A right click (a long press on touch) on a move: its day's operations, every transfer of the month, the sum. */
const actionsOf = (item: WhereItem) => () => [
  openAction(() => void router.push(drillTo({ from: dayOf(item), kinds: ['transfer'] }))),
  { id: 'all', label: t('budgetWhere.allMoves'), icon: ListFilter, run: () => void router.push(all.value) },
  { ...copyAmount(item.value ?? 0, { currency: currency.value, decimals: 0 }), hidden: item.value === null },
]
const subtitle = (item: WhereItem) => [formatDayMonth(item.at), item.comment].filter(Boolean).join(' · ')
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="where-moved" data-where-moved>
    <BudgetCardHeader :title="title" :link="t('budgetWhere.operations')" :to="all" />
    <SectionState
      :loading="props.screen.report.isPending.value"
      :error="props.screen.report.error.value"
      :empty="!view?.movedItems.length"
      :empty-title="t('budgetWhere.noMoves')"
      :rows="2"
      compact
      @retry="props.screen.report.refetch()"
    >
      <div class="divide-y divide-border">
        <RowMenu
          v-for="(item, index) in view?.movedItems ?? []"
          :key="`${item.at}-${index}`"
          :actions="actionsOf(item)"
          :sheet="{ title: t('budgetWhere.to', { name: item.to ?? item.label }), description: subtitle(item) }"
        >
        <RouterLink
          :to="drillTo({ from: dayOf(item), kinds: ['transfer'] })"
          class="flex items-center gap-2 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
          data-where-move
        >
          <ListRow class="min-w-0 flex-1" size="large" :icon="ArrowLeftRight" :title="t('budgetWhere.to', { name: item.to ?? item.label })" :subtitle="subtitle(item)">
            <template #value><Money v-if="item.value !== null" :amount="item.value" :currency="currency" :decimals="0" /></template>
          </ListRow>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </RouterLink>
        </RowMenu>
      </div>
    </SectionState>
  </Card>
</template>
