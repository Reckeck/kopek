<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CalendarDays } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { SectionState } from '@/shared/ui/section-state'

import type { MonthView } from '../../model/use-month-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/** «Ещё в ноябре» (board 439638): what the plan still brings and takes this month, income in green. */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const flow = (item: UpcomingItem) => (Number(item.amount) > 0 ? 'income' : 'expense')
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-upcoming">
    <BudgetCardHeader
      :title="t(`budgetScreen.moreIn.${Number(props.view.month.slice(5, 7))}`)"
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
        <li
          v-for="item in props.view.ahead.value"
          :key="`${item.kind}:${item.source_id}:${item.date}`"
          class="flex items-center gap-3 px-4 py-2.5"
          data-upcoming-row
        >
          <IconBadge :icon="CalendarDays" size="md" />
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
            :flow="flow(item)"
          />
        </li>
      </ul>
    </SectionState>
  </Card>
</template>
