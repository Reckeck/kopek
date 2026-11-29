<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Users } from 'lucide-vue-next'

import { Money } from '@/entities/currency'

/**
 * Q101: spending of the day with no operation of mine behind it — my part of what another participant of a shared
 * event paid, or a write-off. The calendar counts it, so the day lists it under its operations; a row opens the event.
 */
const props = defineProps<{ shares: CalendarShare[]; currency: string }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid border-t border-border" data-day-shares>
    <p class="px-4 pt-3 pb-1 text-sm text-muted-foreground">{{ t('calendarShares.title') }}</p>
    <div class="divide-y divide-border">
      <RouterLink
        v-for="(share, index) in props.shares"
        :key="`${share.event_id}-${index}`"
        :to="{ name: 'money-together-event', params: { id: share.event_id } }"
        class="flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-day-share
      >
        <Users class="size-4 shrink-0 text-muted-foreground" />
        <span class="grid min-w-0 flex-1">
          <span class="truncate font-medium">{{ share.title }}</span>
          <span class="truncate text-xs text-muted-foreground">{{ t('calendarShares.hint') }}</span>
        </span>
        <Money :amount="-Number(share.amount)" :currency="props.currency" :decimals="0" :convert="false" class="shrink-0 tabular-nums" />
      </RouterLink>
    </div>
  </div>
</template>
