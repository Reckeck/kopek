<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CalendarDays, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { UpcomingRow } from '@/shared/ui/upcoming-row'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Впереди» (board 375046): what the month still has planned, in the larger two-line rows, money in green; an autopay
 * has the repeat icon. `title` names another list of the same rows (a day's plans); `bare` draws no card around them
 * (inside the day panel).
 */
const props = defineProps<{ items: UpcomingItem[]; title?: string; bare?: boolean }>()
const { t } = useI18n()

const subtitle = (item: UpcomingItem) => [formatDayMonth(item.date), t(`homeScreen.upcoming.kind.${item.kind}`)].join(' · ')
</script>

<template>
  <component :is="props.bare ? 'div' : Card" :flush="props.bare ? undefined : true" class="overflow-hidden" data-calendar-ahead>
    <h3 class="px-4 pt-4 pb-2 text-base font-medium" :class="props.bare && 'border-t border-border pt-3'">{{ props.title ?? t('calendar.ahead') }}</h3>
    <div class="divide-y divide-border">
      <UpcomingRow v-for="item in props.items" :key="`${item.kind}:${item.source_id}:${item.date}`" :item="item" :subtitle="subtitle(item)">
      <ListRow
        class="px-4"
        size="roomy"
        :title="item.title"
        :subtitle="subtitle(item)"
        :icon="item.kind === 'automation' ? Repeat : CalendarDays"
        :tone="Number(item.amount) > 0 ? 'positive' : 'ink'"
      >
        <template v-if="item.amount !== null" #value>
          <Money :amount="item.amount" :currency="item.asset?.symbol" :decimals="0" :flow="Number(item.amount) > 0 ? 'income' : 'expense'" />
        </template>
      </ListRow>
      </UpcomingRow>
    </div>
  </component>
</template>
