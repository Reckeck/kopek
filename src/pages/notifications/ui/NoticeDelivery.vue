<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { BellOff, Clock, Info } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { usePlatform } from '@/shared/lib/platform'
import { useSettingsStore } from '@/shared/store/settings'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'
import { SwitchRow } from '@/shared/ui/switch-row'

/**
 * How notices arrive (android-bg-notify): the system notifications switch, hiding the details on a locked app, and
 * on Android what stands between a notice and a closed app — notifications blocked in the system, alarms that are
 * not exact, a schedule that cannot be kept. Other platforms answer `null` and show the two switches only.
 */
const { t } = useI18n()
const settings = useSettingsStore()
const queryClient = useQueryClient()
const STATUS_KEY = ['notify-background-status']

const status = useQuery({
  queryKey: STATUS_KEY,
  queryFn: () => call<BackgroundNotifyStatus | null>('notify_background_status'),
  // The user changes it outside the app (the system settings): asked again on every return to the page or the window.
  staleTime: 0,
  refetchOnWindowFocus: true,
})
const { isAndroid } = usePlatform()
const background = computed(() => status.data.value ?? null)
const current = computed(() => settings.vault?.notifications)
const system = computed(() => current.value?.system ?? false)
/** A phone that has not answered yet: the hint's place is held, so its arrival moves nothing below (rule 17). */
const waiting = computed(() => isAndroid.value && system.value && status.isPending.value)
/** What is in the way, the worst first; nothing while system notifications are off. */
const hint = computed(() => {
  const state = background.value
  if (!state || !system.value) return null
  if (!state.notifications_allowed) return 'blocked'
  if (!state.keystore_ok) return 'memory'
  if (!state.exact_alarms_allowed) return 'inexact'
  return null
})

const save = useMutation({
  mutationFn: async (patch: Partial<NotificationSettings>) => {
    if (!current.value) return
    await settings.updateVault({ notifications: { ...current.value, ...patch } })
    // Turned on where the system has not been asked yet (Android 13+): ask now.
    if (patch.system && background.value && !background.value.notifications_allowed) {
      await call('notification_permission', { request: true })
    }
  },
  onSettled: () => queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  meta: { success: 'settings.saved', error: 'settings.saveFailed' },
})
const openNotifications = useMutation({
  mutationFn: () => call('sync_open_notification_settings'),
  onSettled: () => queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  meta: { error: 'noticeDelivery.openFailed', silent: 'the system settings page opening is the outcome' },
})
const openExactAlarms = useMutation({
  mutationFn: () => call('open_exact_alarm_settings'),
  onSettled: () => queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  meta: { error: 'noticeDelivery.openFailed', silent: 'the system settings page opening is the outcome' },
})
</script>

<template>
  <Card flush class="overflow-hidden px-4 pb-1" data-notice-delivery data-tour="notice-delivery">
    <h3 class="truncate pt-4 pb-1 text-base font-medium">{{ t('noticeDelivery.title') }}</h3>
    <div class="flex flex-col divide-y divide-border">
      <div class="py-2">
        <SwitchRow
          id="notice-delivery-system"
          plain
          :model-value="system"
          :label="t('noticeDelivery.system')"
          :hint="t(background ? 'noticeDelivery.systemHintBackground' : 'noticeDelivery.systemHint')"
          label-class="text-base font-medium"
          @update:model-value="(on: boolean) => save.mutate({ system: on })"
        />
      </div>
      <div class="py-2">
        <SwitchRow
          id="notice-delivery-hide-details"
          plain
          :model-value="current?.hide_details_when_locked ?? false"
          :label="t('noticeDelivery.hideDetails')"
          :hint="t('noticeDelivery.hideDetailsHint')"
          label-class="text-base font-medium"
          @update:model-value="(on: boolean) => save.mutate({ hide_details_when_locked: on })"
        />
      </div>
    </div>
    <Skeleton v-if="waiting" class="mt-1 mb-3 h-24 w-full md:h-16" data-notice-delivery-waiting />
    <Alert v-else-if="hint === 'blocked'" variant="warning" class="mt-1 mb-3" data-notice-delivery-hint="blocked">
      <BellOff />
      <div class="flex flex-col items-start gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0">
          <AlertTitle class="line-clamp-none">{{ t('noticeDelivery.blockedTitle') }}</AlertTitle>
          <AlertDescription>{{ t('noticeDelivery.blockedHint') }}</AlertDescription>
        </div>
        <Button type="button" variant="outline" size="sm" class="shrink-0" data-notice-delivery-open @click="openNotifications.mutate()">
          {{ t('noticeDelivery.openSettings') }}
        </Button>
      </div>
    </Alert>
    <Alert v-else-if="hint === 'memory'" variant="muted" class="mt-1 mb-3" data-notice-delivery-hint="memory">
      <Info />
      <AlertTitle class="line-clamp-none">{{ t('noticeDelivery.memoryTitle') }}</AlertTitle>
      <AlertDescription>{{ t('noticeDelivery.memoryHint') }}</AlertDescription>
    </Alert>
    <Alert v-else-if="hint === 'inexact'" variant="muted" class="mt-1 mb-3" data-notice-delivery-hint="inexact">
      <Clock />
      <div class="flex flex-col items-start gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
        <div class="min-w-0">
          <AlertTitle class="line-clamp-none">{{ t('noticeDelivery.inexactTitle') }}</AlertTitle>
          <AlertDescription>{{ t('noticeDelivery.inexactHint') }}</AlertDescription>
        </div>
        <Button type="button" variant="outline" size="sm" class="shrink-0" data-notice-delivery-exact @click="openExactAlarms.mutate()">
          {{ t('noticeDelivery.allowExact') }}
        </Button>
      </div>
    </Alert>
  </Card>
</template>
