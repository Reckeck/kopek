<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { CalendarDays, Clock } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { upcomingEntity } from '@/shared/lib/upcoming-entity'
import { upcomingLocation } from '@/shared/lib/upcoming-link'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

import HomeRow from './HomeRow.vue'

/** «Ближайшие 7 дней» (board 459404): planned money in and out, income in green. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
const route = useRoute()

const query = computed(() => props.home.upcoming)
const rows = computed(() => props.home.week.value.slice(0, 5))
/** Planned and in-transit money whose window opens this week (board «Home — in transit»). */
const expected = computed(() => props.home.expectedWeek.value.slice(0, 3))
const subtitle = (item: UpcomingItem) =>
  [formatDayMonth(item.date), t(`homeScreen.upcoming.kind.${item.kind}`)].join(' · ')
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="upcoming">
    <HomeCardHeader :title="t('homeScreen.upcoming.title')" :link="t('homeScreen.links.plan')" :to="{ name: 'money' }" />
    <SectionState
      compact
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!rows.length && !expected.length"
      :empty-title="t('homeScreen.upcoming.empty')"
      :rows="3"
      @retry="query.refetch()"
    >
      <div class="divide-y divide-border">
        <HomeRow
          v-for="item in rows"
          :key="`${item.kind}:${item.source_id}:${item.date}`"
          :title="item.title"
          :subtitle="subtitle(item)"
          :icon="CalendarDays"
          :tone="Number(item.amount) > 0 ? 'positive' : 'ink'"
          :to="upcomingLocation(item, route.query) ?? undefined"
          :entity="upcomingEntity(item)"
          open-row
          data-upcoming-row
          :data-upcoming-kind="item.kind"
        >
          <template v-if="item.amount !== null" #value>
            <Money :amount="item.amount" :currency="item.asset?.symbol" :decimals="0" :flow="Number(item.amount) > 0 ? 'income' : 'expense'" />
          </template>
        </HomeRow>
        <HomeRow
          v-for="line in expected"
          :key="`expected:${line.id}`"
          :title="line.title"
          :subtitle="line.subtitle"
          :icon="Clock"
          :tone="line.mark === 'transit' ? 'ink' : 'positive'"
          data-upcoming-row
          data-upcoming-kind="expected"
        >
          <template #value><Money :amount="line.amount" :currency="line.currency" :decimals="0" /></template>
        </HomeRow>
      </div>
    </SectionState>
  </Card>
</template>
