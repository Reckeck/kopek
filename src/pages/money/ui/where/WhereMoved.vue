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
import { EntityLink } from '@/shared/ui/entity-link'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'
import { SectionState } from '@/shared/ui/section-state'

import type { WhereScreen } from '../../model/use-where-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Себе · 35 000 ₽» (board 450765): the month's moves to own wallets, biggest first — where to, the day and the note;
 * a move opens the operations of its day, the wallet's name that wallet, «Операции ›» every transfer of the month.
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
        <div class="relative flex items-center gap-2 px-4 pointer-fine:hover:bg-muted/50">
          <RouterLink
            :to="drillTo({ from: dayOf(item), kinds: ['transfer'] })"
            :aria-label="t('budgetWhere.to', { name: item.to ?? item.label })"
            class="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            data-where-move
          />
          <ListRow
            class="pointer-events-none min-w-0 flex-1"
            size="large"
            :icon="ArrowLeftRight"
            :title="t('budgetWhere.to', { name: item.to ?? item.label })"
            :subtitle="subtitle(item)"
          >
            <template #title>
              <i18n-t keypath="budgetWhere.to" tag="span">
                <template #name>
                  <!-- The receiving wallet opens its page, above the row's see-through link to the day's moves. -->
                  <EntityLink
                    v-if="item.to_store_id"
                    :target="{ kind: 'store', id: item.to_store_id }"
                    :label="item.to ?? item.label"
                    plain
                    :menu="false"
                    class="pointer-events-auto relative inline text-current"
                  />
                  <template v-else>{{ item.to ?? item.label }}</template>
                </template>
              </i18n-t>
            </template>
            <template #value><Money v-if="item.value !== null" :amount="item.value" :currency="currency" :decimals="0" /></template>
          </ListRow>
          <ChevronRight class="pointer-events-none size-4 shrink-0 text-muted-foreground" />
        </div>
        </RowMenu>
      </div>
    </SectionState>
  </Card>
</template>
