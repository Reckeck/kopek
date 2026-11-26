<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CalendarDays, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

/** «Впереди» (board 375046): what the month still has planned, in the larger two-line rows, money in green; an autopay has the repeat icon. */
const props = defineProps<{ items: UpcomingItem[] }>()
const { t } = useI18n()

const subtitle = (item: UpcomingItem) => [formatDayMonth(item.date), t(`homeScreen.upcoming.kind.${item.kind}`)].join(' · ')
</script>

<template>
  <Card flush class="overflow-hidden" data-calendar-ahead>
    <h3 class="px-4 pt-4 pb-1 text-lead font-semibold">{{ t('calendar.ahead') }}</h3>
    <div class="divide-y divide-border">
      <ListRow
        v-for="item in props.items"
        :key="`${item.kind}:${item.source_id}:${item.date}`"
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
    </div>
  </Card>
</template>
