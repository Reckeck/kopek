<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Users } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ListRow } from '@/shared/ui/list-row'
import { interactiveVariants } from '@/shared/ui/interactive'

/**
 * Q101: spending of the day with no operation of mine behind it — my part of what another participant of a shared
 * event paid, or a write-off. The calendar counts it, so the day lists it under its operations; a row opens the event.
 */
const props = defineProps<{ shares: CalendarShare[]; currency: string }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid border-t border-border" data-day-shares data-tour="calendar-shares">
    <p class="px-4 pt-3 pb-1 text-sm text-muted-foreground">{{ t('calendarShares.title') }}</p>
    <div class="divide-y divide-border">
      <RouterLink
        v-for="(share, index) in props.shares"
        :key="`${share.event_id}-${index}`"
        :to="{ name: 'money-together-event', params: { id: share.event_id } }"
        class="block px-4"
        :class="interactiveVariants({ kind: 'row' })"
        data-day-share
      >
        <ListRow :title="share.title" :subtitle="t('calendarShares.hint')" :icon="Users">
          <template #value><Money :amount="-Number(share.amount)" :currency="props.currency" :decimals="0" :convert="false" /></template>
        </ListRow>
      </RouterLink>
    </div>
  </div>
</template>
