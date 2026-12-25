<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { NotificationJournal, useUnreadNotices } from '@/widgets/notification-list'
import { PriceAlertList } from '@/widgets/price-alert-list'
import { ReminderList } from '@/widgets/reminder-list'
import { PriceAlertDialog } from '@/features/price-alert-edit'
import { ReminderDialog } from '@/features/reminder-edit'
import { useAreas } from '@/shared/lib/areas'
import { Badge } from '@/shared/ui/badge'
import { PageColumn } from '@/shared/ui/page-container'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { type NoticeView, noticeViewOf, shownViews, viewQuery } from '../lib/notice-views'
import NoticeCategories from './NoticeCategories.vue'

/**
 * «Уведомления» (soon-notices B; the profile menu's row): one page for what the app tells — the journal with the
 * unread count, the reminders (the automatic ones on top), the price alerts (advanced level) and what to notify about,
 * chips over one column, the view in `?view=`. `?new=reminder` opens a new reminder,
 * `?new=alert` a new price alert (advanced level).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const areas = useAreas()
const { unread } = useUnreadNotices()
const views = computed(() => shownViews(areas.on.value.advanced))
const view = computed(() => noticeViewOf(route.query.view, views.value))
const reminderOpen = ref(false)
const alertOpen = ref(false)

function pick(value: unknown) {
  if (typeof value !== 'string' || !views.value.includes(value as NoticeView)) return
  void router.replace({ query: viewQuery(value as NoticeView) })
}
watch(
  () => route.query.new,
  (kind) => {
    if (kind === 'reminder') reminderOpen.value = true
    else if (kind === 'alert' && views.value.includes('alerts')) alertOpen.value = true
    else return
    void router.replace({ query: { ...route.query, new: undefined, view: kind === 'alert' ? 'alerts' : 'reminders' } })
  },
  { immediate: true },
)
</script>

<template>
  <PageColumn data-notifications-page>
    <ToggleGroup
      type="single"
      variant="chip"
      :spacing="2"
      class="flex-wrap justify-start"
      :aria-label="t('noticesPage.views')"
      :model-value="view"
      data-tour="notifications-views"
      @update:model-value="pick"
    >
      <ToggleGroupItem v-for="value in views" :key="value" :value="value" class="gap-1.5 px-4 text-sm" :data-notifications-view="value">
        {{ t(`noticesPage.view.${value}`) }}
        <Badge v-if="value === 'journal' && unread" variant="secondary" data-notifications-unread>{{ unread }}</Badge>
      </ToggleGroupItem>
    </ToggleGroup>
    <NotificationJournal v-if="view === 'journal'" @settings="pick('settings')" />
    <ReminderList v-else-if="view === 'reminders'" data-bills-reminders data-tour="bills-reminders" />
    <PriceAlertList v-else-if="view === 'alerts'" data-tour="notifications-alerts" />
    <NoticeCategories v-else />
    <ReminderDialog v-model:open="reminderOpen" />
    <PriceAlertDialog v-model:open="alertOpen" />
  </PageColumn>
</template>
