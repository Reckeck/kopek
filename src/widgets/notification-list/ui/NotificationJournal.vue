<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { Bell, CheckCheck } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { formatDate, formatDateTime } from '@/shared/lib/format'
import { noticeRoute, reachable } from '@/shared/lib/notice-link'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

import { groupByDay } from '../lib/group-by-day'
import { useUnreadNotices } from '../model/use-unread-notices'

/**
 * The journal of «Уведомления» (soon-notices B, the page's first view): what the app told the user, by day, newest
 * first; unread ones stand out. A record opens the screen it names and is read; the empty journal leads to the view
 * where the categories are chosen (`settings`).
 */
const { t } = useI18n()
const router = useRouter()
const queryClient = useQueryClient()
const emit = defineEmits<{ settings: [] }>()

const { notices, unread } = useUnreadNotices()
const days = computed(() => groupByDay(notices.data.value ?? []))

const markRead = useMutation({
  mutationFn: (keys: string[] | null) => call('mark_notifications_read', { keys }),
  onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  meta: {
    error: 'notices.markFailed',
    success: (_data, keys) => (keys ? t('notices.markedRead') : t('notices.allRead')),
  },
})

function openNotice(record: NoticeRecord) {
  if (!record.read) markRead.mutate([record.key])
  const target = noticeRoute(record.link, router.currentRoute.value.query)
  if (!target) return
  void router.push(reachable(router, target))
}
</script>

<template>
  <div class="grid min-w-0 gap-3" data-notifications>
    <Button v-if="unread" variant="outline" size="sm" class="w-fit" data-notifications-read-all data-tour="notifications-read-all" @click="markRead.mutate(null)">
      <CheckCheck class="size-4" />
      {{ t('notices.readAll') }}
    </Button>
    <EmptyState v-if="!days.length" compact :icon="Bell" :title="t('notices.empty')" :description="t('notices.emptyHint')">
      <Button variant="outline" size="sm" @click="emit('settings')">{{ t('notices.openSettings') }}</Button>
    </EmptyState>
    <section v-for="[day, records] in days" :key="day" class="grid gap-1" data-notifications-day>
      <p class="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ formatDate(records[0].delivered_at) }}</p>
      <Button
        v-for="record in records"
        :key="record.key"
        variant="row"
        size="block"
        :class="cn('grid gap-0.5 rounded-md px-3 py-2 text-left text-sm', !record.read && 'bg-primary/5')"
        :data-notice="record.key"
        :data-unread="!record.read || undefined"
        @click="openNotice(record)"
      >
        <span class="flex items-center justify-between gap-2">
          <span class="flex min-w-0 items-center gap-1.5 font-medium">
            <span v-if="!record.read" class="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            <span class="truncate">{{ record.title }}</span>
          </span>
          <span class="shrink-0 text-xs text-muted-foreground tabular-nums">{{ formatDateTime(record.delivered_at) }}</span>
        </span>
        <span v-if="record.body" class="text-muted-foreground">{{ record.body }}</span>
      </Button>
    </section>
  </div>
</template>
