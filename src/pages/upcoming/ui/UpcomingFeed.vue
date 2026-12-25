<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CalendarDays, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { UpcomingRow } from '@/shared/ui/upcoming-row'

import type { FeedDay } from '../lib/upcoming-feed'
import ExpectedRow from './ExpectedRow.vue'

/**
 * The feed of «Скоро»: one card per day, the planned items (each opens what planned it) and the expected money of
 * that day with its «Пришло» / «Сдвинуть» / «Отменить».
 */
const props = defineProps<{ days: FeedDay[]; names: Map<string, string> }>()
const emit = defineEmits<{ arrived: [ExpectedView]; shift: [ExpectedView]; cancel: [ExpectedView] }>()
const { t } = useI18n()

const kindOf = (item: UpcomingItem) => t(`homeScreen.upcoming.kind.${item.kind}`)
const keyOf = (item: UpcomingItem) => `${item.kind}:${item.source_id}:${item.date}`
</script>

<template>
  <Card v-for="day in props.days" :key="day.date" flush class="scroll-mt-4 overflow-hidden" :data-upcoming-day="day.date">
    <h3 class="px-4 pt-3 text-sm font-medium text-muted-foreground">{{ formatDayMonth(day.date) }}</h3>
    <ul class="divide-y divide-border">
      <template v-for="entry in day.entries" :key="entry.kind === 'item' ? keyOf(entry.item) : entry.view.id">
        <li v-if="entry.kind === 'item'" data-upcoming-item>
          <UpcomingRow :item="entry.item" :subtitle="kindOf(entry.item)">
            <ListRow
              class="px-4"
              size="roomy"
              :title="entry.item.title"
              :subtitle="kindOf(entry.item)"
              :icon="entry.item.kind === 'automation' ? Repeat : CalendarDays"
              :tone="Number(entry.item.amount) > 0 ? 'positive' : 'ink'"
            >
              <template v-if="entry.item.amount !== null" #value>
                <Money
                  :amount="entry.item.amount"
                  :currency="entry.item.asset?.symbol"
                  :decimals="0"
                  :flow="Number(entry.item.amount) > 0 ? 'income' : 'expense'"
                />
              </template>
            </ListRow>
          </UpcomingRow>
        </li>
        <ExpectedRow
          v-else
          class="px-4"
          :item="entry.view"
          :names="props.names"
          @arrived="emit('arrived', entry.view)"
          @shift="emit('shift', entry.view)"
          @cancel="emit('cancel', entry.view)"
        />
      </template>
    </ul>
  </Card>
</template>
