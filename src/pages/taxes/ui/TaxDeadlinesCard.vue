<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Percent } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pluralForm } from '@/shared/lib/format'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { deadlineLines } from '../lib/tax-board'
import TaxCardHead from './TaxCardHead.vue'

/**
 * «Ближайшие сроки» (board «Tax board»): the open deadlines, the earliest first, each «отложено» while the reserve
 * covers it, else «не отложено» in red; «Календарь ›» opens «Сроки».
 */
const props = defineProps<{ board: TaxBoardView; limit?: number }>()
const { t, locale } = useI18n()
const lines = computed(() =>
  deadlineLines(props.board.deadlines, props.board.reserve.enabled ? Number(props.board.reserve.set_aside) : 0, props.board.as_of).slice(
    0,
    props.limit ?? 3,
  ),
)
const dated = (date: string) => {
  const text = formatDayMonth(date)
  return date.slice(0, 4) === props.board.as_of.slice(0, 4) ? text : `${text} ${date.slice(0, 4)}`
}
const when = (days: number) => (days <= 60 ? t(`taxBoard.inDays.${pluralForm(days, locale.value)}`, { count: days }) : '')
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-deadlines>
    <TaxCardHead :title="t('taxBoard.deadlines')" :link="t('taxBoard.calendar')" :to="{ name: 'money-tax-calendar' }" />
    <p v-if="!lines.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('taxBoard.noDeadlines') }}</p>
    <div class="divide-y divide-border">
      <div v-for="line in lines" :key="`${line.deadline.kind}-${line.deadline.date}`" class="flex items-center gap-3 px-4 py-3" :data-tax-deadline="line.deadline.kind">
        <IconBadge :icon="line.deadline.kind === 'contributions_fixed' ? CalendarDays : Percent" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="text-base font-medium">{{ t(`taxBoard.kind.${line.deadline.kind}`) }}</span>
          <span class="text-sm text-muted-foreground">
            {{ t('taxBoard.until', { date: dated(line.deadline.date) }) }}<template v-if="when(line.days)"> · {{ when(line.days) }}</template>
          </span>
        </span>
        <span class="grid shrink-0 justify-items-end gap-0.5 text-right">
          <Money :amount="line.left" currency="rub" :decimals="0" class="font-medium" :class="!line.reserved && 'text-destructive'" />
          <span class="text-xs text-muted-foreground">{{ t(line.reserved ? 'taxBoard.reserved' : 'taxBoard.notReserved') }}</span>
        </span>
      </div>
    </div>
  </Card>
</template>
