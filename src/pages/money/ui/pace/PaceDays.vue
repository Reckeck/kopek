<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { MonthHeatGrid } from '@/widgets/spending-calendar'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { PaceView } from '../../model/use-pace-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Траты по дням» (boards 475205, 996696): the month's spending as a heat map under the dearest day; a day opens its
 * screen, «Календарь ›» the operations calendar.
 */
const props = defineProps<{ view: PaceView }>()
const { t } = useI18n()
const router = useRouter()

function pick(date: string) {
  void router.push({ name: 'transactions-day', params: { date } })
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="pace-days" data-pace-days>
    <BudgetCardHeader :title="t('budgetPace.days')" :link="t('budgetPace.calendar')" :to="{ name: 'transactions-calendar' }" />
    <p class="-mt-1 px-4 text-xs text-muted-foreground">
      <template v-if="props.view.priciest.value">
        {{ t('budgetPace.priciest', { date: formatDayMonth(`${props.view.priciest.value.date}T12:00:00`) }) }}
        <Money :amount="props.view.priciest.value.spent" :currency="props.view.currency.value" :decimals="0" />
      </template>
      <template v-else>&nbsp;</template>
    </p>
    <SectionState
      skeleton="chart"
      :loading="props.view.calendar.isPending.value"
      :error="props.view.calendar.error.value"
      @retry="props.view.calendar.refetch()"
    >
      <div class="p-4 pt-3">
        <MonthHeatGrid v-if="props.view.calendar.data.value" :month="props.view.calendar.data.value" tight @pick="pick">
          <!-- «15 тыс ₽» at the scale's end, as on the board. -->
          <template #max="{ max }"><Money :amount="max" :currency="props.view.calendar.data.value.currency" compact :convert="false" /></template>
        </MonthHeatGrid>
      </div>
    </SectionState>
  </Card>
</template>
