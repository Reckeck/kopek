<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { CalendarDays, Clock } from 'lucide-vue-next'

import { ExpectedArrivedDialog, useExpectedActions } from '@/features/expected-settle'
import { useAreas } from '@/shared/lib/areas'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { ArchiveFold } from '@/shared/ui/archive-fold'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { useUpcoming } from '../model/use-upcoming'
import ExpectedRow from './ExpectedRow.vue'
import UpcomingFeed from './UpcomingFeed.vue'
import UpcomingTotals from './UpcomingTotals.vue'
import UtilitiesPage from './utilities/UtilitiesPage.vue'

/**
 * «Скоро» (soon-notices A; route `money-upcoming`): what comes and what leaves in the next days as one feed by date —
 * the money in transit on top, the planned payments, bills, debts and reminders interleaved with the planned one-off
 * expected money, the recently done under «Прошло», then the homes' utilities (`?view=utilities` scrolls there).
 * The expected money shows at the advanced level only, where it can be created.
 */
const { t } = useI18n()
const route = useRoute()
const areas = useAreas()
const feed = useUpcoming()
const utilitiesShown = computed(() => areas.shown('money-upcoming', { view: 'utilities' }))
const actions = useExpectedActions()
const arriving = ref<ExpectedView | null>(null)
const arrivedOpen = computed({
  get: () => arriving.value !== null,
  set: (isOpen: boolean) => {
    if (!isOpen) arriving.value = null
  },
})
const doneOpen = ref(false)
const utilities = ref<HTMLElement | null>(null)
const empty = computed(() => !feed.days.value.length && !feed.transit.value.length && !feed.done.value.length)
const showDay = (date: string) =>
  document.querySelector(`[data-upcoming-day="${date}"]`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
onMounted(async () => {
  if (route.query.view !== 'utilities') return
  await nextTick()
  utilities.value?.scrollIntoView?.({ block: 'start' })
})
</script>

<template>
  <PageColumn data-upcoming-page>
    <div v-if="feed.expectedShown.value" class="grid grid-cols-2 gap-2 md:flex" data-button-row data-tour="upcoming-actions">
      <Button data-planned-new="transfer" @click="openQuickAdd({ kind: 'transfer' })"><CalendarDays class="size-4" />{{ t('planned.plan') }}</Button>
      <Button variant="outline" data-planned-new="topup" @click="openQuickAdd({ kind: 'topup' })"><Clock class="size-4" />{{ t('planned.expect') }}</Button>
    </div>
    <UpcomingTotals
      :coming="feed.totals.value.coming"
      :leaving="feed.totals.value.leaving"
      :bars="feed.bars.value"
      :currency="feed.base.value"
      :loading="feed.loading.value"
      @pick="showDay"
    />
    <SectionState
      :loading="feed.loading.value"
      :error="feed.error.value"
      :empty="empty"
      :empty-title="t('upcoming.empty')"
      :empty-description="t(feed.expectedShown.value ? 'planned.emptyHint' : 'upcoming.emptyHint')"
      :rows="3"
      @retry="feed.refetch()"
    >
      <div class="grid min-w-0 gap-3" data-tour="upcoming-feed">
        <Card v-if="feed.transit.value.length" flush class="px-4 pt-3" data-planned-section="transit">
          <p class="text-sm font-medium text-muted-foreground">{{ t('planned.section.transit', { count: feed.transit.value.length }) }}</p>
          <ul class="divide-y divide-border">
            <ExpectedRow
              v-for="item in feed.transit.value"
              :key="item.id"
              :item="item"
              :names="feed.names.value"
              @arrived="arriving = item"
              @shift="actions.shift.mutate(item)"
              @cancel="actions.cancel.mutate(item)"
            />
          </ul>
        </Card>
        <UpcomingFeed
          :days="feed.days.value"
          :names="feed.names.value"
          @arrived="arriving = $event"
          @shift="actions.shift.mutate($event)"
          @cancel="actions.cancel.mutate($event)"
        />
        <Card v-if="feed.done.value.length" flush class="overflow-hidden" data-planned-section="done">
          <ArchiveFold v-model:open="doneOpen" :label="t('upcoming.done', { count: feed.done.value.length })" data-upcoming-done>
            <ul class="divide-y divide-border px-4">
              <ExpectedRow v-for="item in feed.done.value" :key="item.id" :item="item" :names="feed.names.value" />
            </ul>
          </ArchiveFold>
        </Card>
      </div>
    </SectionState>
    <section
      v-if="utilitiesShown"
      ref="utilities"
      class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
      data-bills-utilities
      data-tour="bills-utilities"
    >
      <h2 class="min-w-0 truncate text-lg font-semibold">{{ t('billsPage.utilities') }}</h2>
      <UtilitiesPage />
    </section>
    <ExpectedArrivedDialog v-if="arriving" v-model:open="arrivedOpen" :item="arriving" />
  </PageColumn>
</template>
