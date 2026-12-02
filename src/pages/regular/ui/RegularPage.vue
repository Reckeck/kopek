<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { ReminderList } from '@/widgets/reminder-list'
import { ReminderDialog } from '@/features/reminder-edit'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Tabs } from '@/shared/ui/tabs'

import { REGULAR_VIEWS, type RegularView, regularViewOf } from '../lib/regular-views'
import PaymentsCalendarPage from './calendar/PaymentsCalendarPage.vue'
import UtilitiesPage from './utilities/UtilitiesPage.vue'

/**
 * «Регулярные» as one page (owner, 27.11, Q33): a switch over «Календарь» (the payments by day), «Коммунальные» (a
 * property's bill and meters) and «Напоминания». The view is `?view=`. The payments list lives in «Автоматизации»
 * (Q116, D1), the first link below.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const view = computed<RegularView>({
  get: () => regularViewOf(route.query.view),
  // A view starts clean: the calendar's `?day=` or a utility sheet belong to the view they were in.
  set: (next) => void router.replace({ query: next === 'calendar' ? {} : { view: next } }),
})
const areas = useAreas()
/** A view of an area that is off leaves the switcher (D7). */
const tabs = computed(() =>
  REGULAR_VIEWS.filter((value) => areas.shown('money-regular', { view: value })).map((value) => ({
    value,
    label: t(`fewerPages.regular.${value}`),
  })),
)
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
/** The ways on to what books money by rules (owner option A, Q9): «Автоматизации» and their journal. */
const LINKS = [
  { key: 'automations', to: { name: 'automations' }, label: 'nav.automations' },
  { key: 'journal', to: { name: 'automations-journal' }, label: 'automations.tab.journal' },
] as const
const VIEWS = { calendar: PaymentsCalendarPage, utilities: UtilitiesPage, reminders: ReminderList }
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-regular-views>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-2">
      <Tabs v-model="view" :tabs="tabs" data-tour="regular-views" />
      <nav v-if="areas.on.value.advanced" class="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground" :aria-label="t('regularScreen.title')" data-regular-links>
        <template v-for="(link, index) in LINKS" :key="link.key">
          <span v-if="index" aria-hidden="true">·</span>
          <Button as-child variant="link" class="h-auto px-0 text-sm font-normal text-muted-foreground hover:text-foreground">
            <RouterLink :to="link.to" :data-regular-link="link.key">{{ t(link.label) }}</RouterLink>
          </Button>
        </template>
      </nav>
    </div>
    <component :is="VIEWS[view]" :key="view" />
    <ReminderDialog v-model:open="reminderOpen" />
  </div>
</template>
