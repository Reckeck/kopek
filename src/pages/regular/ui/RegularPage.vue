<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Bell, CalendarDays, History, List, Plus, Workflow, Zap } from 'lucide-vue-next'

import { AutomationEditorHost } from '@/widgets/automation-list'
import { ReminderList } from '@/widgets/reminder-list'
import { ReminderDialog } from '@/features/reminder-edit'
import { useAreas } from '@/shared/lib/areas'
import { useIsPhone } from '@/shared/lib/phone'
import { BackChip } from '@/shared/ui/back-chip'
import { Button } from '@/shared/ui/button'
import { PageColumn } from '@/shared/ui/page-container'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { type RegularView, isMainView, regularViewOf } from '../lib/regular-views'
import { REGULAR_KIT } from '../model/regular-kit'
import { usePaymentsMonth } from '../model/use-payments-month'
import PaymentsCalendarPage from './calendar/PaymentsCalendarPage.vue'
import PaymentsMonthList from './list/PaymentsMonthList.vue'
import PaymentsMore from './PaymentsMore.vue'
import UtilitiesPage from './utilities/UtilitiesPage.vue'

/**
 * «Платежи» (budget rework W2, D8; the route stays `money-regular`): the month's payments as a list or as a calendar by
 * day — an icon toggle in the toolbar, beside «Новый платёж» — and «Ещё» under them: the utilities, the reminders and,
 * at the advanced level, «Автоматизации» with their journal. The view is `?view=`; the utilities and the reminders open
 * over the page with a chip back to it. At the simple level a payment's form opens here (the detail panel, a sheet on a
 * phone); the advanced level edits on «Автоматизации».
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const areas = useAreas()
const phone = useIsPhone()
const payments = usePaymentsMonth()
const view = computed<RegularView>(() => {
  const asked = regularViewOf(route.query.view)
  // A view of an area that is off is not offered (D7): the list stands in.
  return areas.shown('money-regular', { view: asked }) ? asked : 'list'
})
const main = computed(() => isMainView(view.value))
/** The toggle swaps the picture in place: the calendar's `?day=` belongs to the calendar, Back leaves the page. */
function show(next: unknown) {
  if (next !== 'list' && next !== 'calendar') return
  void router.replace({ query: next === 'list' ? {} : { view: next } })
}
const simple = computed(() => !areas.on.value.advanced)
/** `?new=reminder` (it opened over «Автоматизации» before Q33) opens a new reminder here. */
const reminderOpen = ref(false)
watch(
  () => route.query.new,
  (kind) => {
    if (kind !== 'reminder') return
    reminderOpen.value = true
    void router.replace({ query: { ...route.query, new: undefined, view: 'reminders' } })
  },
  { immediate: true },
)
const TOGGLE = [
  { value: 'list', icon: List },
  { value: 'calendar', icon: CalendarDays },
] as const
/** The ways on: the page's other views, then what books money by rules (owner option A, Q9) at the advanced level. */
const more = computed(() =>
  [
    { key: 'utilities', to: { query: { view: 'utilities' } }, icon: Zap, shown: areas.shown('money-regular', { view: 'utilities' }) },
    { key: 'reminders', to: { query: { view: 'reminders' } }, icon: Bell, shown: areas.shown('money-regular', { view: 'reminders' }) },
    { key: 'automations', to: { name: 'automations' }, icon: Workflow, shown: areas.on.value.advanced },
    { key: 'journal', to: { name: 'automations-journal' }, icon: History, shown: areas.on.value.advanced },
  ].filter((row) => row.shown),
)
const VIEWS = { list: PaymentsMonthList, calendar: PaymentsCalendarPage, utilities: UtilitiesPage, reminders: ReminderList }
</script>

<template>
  <PageColumn data-regular-views :data-regular-view="view">
    <div v-if="main" class="flex items-center justify-between gap-3" data-tour="regular-views">
      <ToggleGroup type="single" variant="outline" :model-value="view" :aria-label="t('payments.view.label')" data-regular-toggle @update:model-value="show">
        <ToggleGroupItem
          v-for="item in TOGGLE"
          :key="item.value"
          :value="item.value"
          :title="t(`fewerPages.regular.${item.value}`)"
          :aria-label="t(`fewerPages.regular.${item.value}`)"
          :data-regular-show="item.value"
        >
          <component :is="item.icon" class="size-4.5" />
        </ToggleGroupItem>
      </ToggleGroup>
      <Button variant="outline" data-regular-new data-tour="payments-new" @click="payments.open(payments.newTo())">
        <Plus />
        {{ t('payments.new') }}
      </Button>
    </div>
    <div v-else class="flex min-w-0 items-center gap-3" data-tour="regular-views">
      <BackChip :to="route.path" :label="t('regularScreen.title')" />
      <h2 class="min-w-0 truncate text-lg font-semibold" data-regular-heading>{{ t(`fewerPages.regular.${view}`) }}</h2>
    </div>
    <component :is="VIEWS[view]" :key="view" />
    <PaymentsMore v-if="main && more.length" :rows="more" />
    <ReminderDialog v-model:open="reminderOpen" />
    <AutomationEditorHost v-if="simple && phone" :kit="REGULAR_KIT" :account="null" phone />
    <template v-if="simple && !phone" #panel>
      <AutomationEditorHost :kit="REGULAR_KIT" :account="null" :phone="false" />
    </template>
  </PageColumn>
</template>
