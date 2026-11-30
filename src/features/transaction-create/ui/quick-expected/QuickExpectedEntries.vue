<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, ChevronRight, Clock, RefreshCw } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { type QuickExpectedState, expectedEntries } from '../../lib/quick-expected'
import type { QuickKind } from '../../lib/quick-form'

/** Board «Date — plan or in transit»: under the calendar, what the money is when it is not booked now. */
const props = defineProps<{ kind: QuickKind }>()
const emit = defineEmits<{ pick: [state: QuickExpectedState] }>()
const { t } = useI18n()
const ICONS = { planned: CalendarDays, in_transit: Clock, refund: RefreshCw } as const
const entries = computed(() => expectedEntries(props.kind))
</script>

<template>
  <ul v-if="entries.length" class="grid divide-y divide-border border-t border-border" data-quick-expected-entries data-tour="quick-in-transit">
    <li v-for="state in entries" :key="state">
      <Button
        type="button"
        variant="ghost"
        size="block"
        class="min-h-14 w-full gap-3 rounded-none px-0 py-2 text-left font-normal"
        :data-quick-expected-entry="state"
        @click="emit('pick', state)"
      >
        <IconBadge :icon="ICONS[state]" size="md" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="font-medium">{{ t(`quickExpected.entry.${state}`) }}</span>
          <span class="text-sm text-muted-foreground">{{ t(`quickExpected.entryHint.${state}`) }}</span>
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </li>
  </ul>
</template>
