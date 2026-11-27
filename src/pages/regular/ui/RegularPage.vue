<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { ReminderList } from '@/widgets/reminder-list'
import { ReminderDialog } from '@/features/reminder-edit'
import { Tabs } from '@/shared/ui/tabs'

import { REGULAR_VIEWS, type RegularView, regularViewOf } from '../lib/regular-views'
import PaymentsCalendarPage from './calendar/PaymentsCalendarPage.vue'
import RegularList from './RegularList.vue'
import UtilitiesPage from './utilities/UtilitiesPage.vue'

/**
 * «Регулярные» as one page (owner, 27.11, Q33): a switch over «Платежи» (the repeats, subscriptions and the bill),
 * «Календарь» (the payments by day), «Коммунальные» (a property's bill and meters) and «Напоминания». The view is
 * `?view=`; the old addresses of the calendar, the utilities and the reminders redirect here.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const view = computed<RegularView>({
  get: () => regularViewOf(route.query.view),
  // A view starts clean: the list's `?edit=`, the calendar's `?day=` or a utility sheet belong to the view they were in.
  set: (next) => void router.replace({ query: next === 'list' ? {} : { view: next } }),
})
const tabs = computed(() => REGULAR_VIEWS.map((value) => ({ value, label: t(`fewerPages.regular.${value}`) })))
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
const VIEWS = { list: RegularList, calendar: PaymentsCalendarPage, utilities: UtilitiesPage, reminders: ReminderList }
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-regular-views>
    <Tabs v-model="view" :tabs="tabs" data-tour="regular-views" />
    <component :is="VIEWS[view]" :key="view" />
    <ReminderDialog v-model:open="reminderOpen" />
  </div>
</template>
