<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { CalendarDays, Repeat } from 'lucide-vue-next'

import { MINE_KEY } from '@/widgets/automation-list'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { upcomingEntity } from '@/shared/lib/upcoming-entity'
import { call } from '@/shared/api/ipc'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { IconBadge } from '@/shared/ui/icon-badge'
import { SectionState } from '@/shared/ui/section-state'

import type { MonthView } from '../../model/use-month-view'
import { ownTransferIds, upcomingFlow } from '../../lib/month-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Ещё в ноябре» (board 439638): what the plan still brings and takes this month, income in green; a transfer between
 * own wallets has the repeat mark and a plain sum.
 */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const mine = useQuery({ queryKey: MINE_KEY, queryFn: () => call<MineItem[]>('list_my_automations') })
const transfers = computed(() => ownTransferIds(mine.data.value ?? []))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-upcoming">
    <BudgetCardHeader
      :title="t(`budgetScreen.moreIn.${Number(props.view.today.slice(5, 7))}`)"
      :link="t('budgetScreen.plan')"
      :to="{ name: 'money-plan' }"
    />
    <SectionState
      :loading="props.view.upcoming.isPending.value"
      :error="props.view.upcoming.error.value"
      :empty="!props.view.ahead.value.length"
      :empty-title="t('budgetScreen.nothingAhead')"
      :rows="3"
      @retry="props.view.upcoming.refetch()"
    >
      <ul class="divide-y divide-border">
        <!-- A right click (a long press on touch) on an automation, a reminder or a loan: its card's actions. -->
        <EntityMenu
          v-for="item in props.view.ahead.value"
          :key="`${item.kind}:${item.source_id}:${item.date}`"
          :target="upcomingEntity(item) ?? { kind: 'tx', id: '' }"
          :title="item.title"
          :disabled="!upcomingEntity(item)"
        >
        <li
          class="flex items-center gap-3 px-4 py-2.5"
          data-upcoming-row
        >
          <IconBadge :icon="upcomingFlow(item, transfers) ? CalendarDays : Repeat" size="md" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-base font-medium">{{ item.title }}</p>
            <p class="truncate text-sm text-muted-foreground">{{ formatDayMonth(item.date) }}</p>
          </div>
          <Money
            v-if="item.amount !== null"
            class="shrink-0 text-base font-medium"
            :amount="item.amount"
            :currency="item.asset?.symbol"
            :decimals="0"
            :flow="upcomingFlow(item, transfers)"
          />
        </li>
        </EntityMenu>
      </ul>
    </SectionState>
  </Card>
</template>
