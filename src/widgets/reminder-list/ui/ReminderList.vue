<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { ChevronRight } from 'lucide-vue-next'

import { ReminderDialog } from '@/features/reminder-edit'
import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { groupReminders } from '../lib/reminder'
import AutoReminders from './AutoReminders.vue'
import ReminderRow from './ReminderRow.vue'

/**
 * «Напоминания» (boards 1030089 desktop, 483179 phone): «Сегодня и скоро» — what is late, due today
 * and later — then the switches of «Сами из данных». A row opens its reminder (done and delete are
 * there); what is done waits in its own card under them (the board has no done state). `covered`: the sources another
 * block of the page already shows (a home's bill card on «Счета»), left out so nothing is listed twice.
 */
const props = defineProps<{ covered?: ReminderSource[] }>()
const { t } = useI18n()
const queryClient = useQueryClient()
const reminders = useQuery({
  queryKey: ['reminders'],
  queryFn: () => call<Reminder[]>('list_reminders'),
  placeholderData: keepPreviousData,
})
const isCovered = (reminder: Reminder) =>
  (props.covered ?? []).some((source) => source.kind === reminder.source?.kind && source.id === reminder.source.id)
const groups = computed(() => groupReminders((reminders.data.value ?? []).filter((reminder) => !isCovered(reminder))))
const active = computed(() => groups.value.filter((group) => group.key !== 'done'))
const done = computed(() => groups.value.find((group) => group.key === 'done'))
const refresh = () => {
  for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
}

const remove = useMutation({
  mutationFn: (id: string) => call('delete_reminder', { id }),
  onSuccess: refresh,
  meta: { error: 'reminder.deleteFailed', success: 'reminder.deleted' },
})

const dialogOpen = ref(false)
const editing = ref<Reminder | null>(null)
function openDialog(reminder: Reminder | null) {
  editing.value = reminder
  dialogOpen.value = true
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6">
    <Card flush class="overflow-hidden" data-reminders-soon>
      <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 class="text-base font-medium">{{ t('reminder.soon.title') }}</h2>
        <Button
          variant="ghost"
          size="sm"
          class="shrink-0 gap-0.5 px-2 text-sm text-muted-foreground hover:text-foreground"
          :aria-label="t('reminder.new')"
          data-tour="reminder-new"
          @click="openDialog(null)"
        >
          {{ t('reminder.soon.new') }}
          <ChevronRight class="size-4" />
        </Button>
      </div>
      <SectionState
        :loading="reminders.isPending.value"
        :error="reminders.error.value"
        :empty="!active.length"
        :empty-title="t('reminder.empty')"
        :empty-description="t('reminder.intro')"
        :rows="3"
        skeleton="operations"
        @retry="reminders.refetch()"
      >
        <ul class="divide-y divide-border pb-1">
          <template v-for="group in active" :key="group.key">
            <li v-for="reminder in group.items" :key="reminder.id">
              <ReminderRow :reminder="reminder" :group="group.key" @open="openDialog(reminder)" @remove="remove.mutate(reminder.id)" />
            </li>
          </template>
        </ul>
      </SectionState>
    </Card>
    <AutoReminders />
    <Card v-if="done" flush class="overflow-hidden" data-reminders-done>
      <h2 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('reminder.group.done') }}</h2>
      <ul class="divide-y divide-border pb-1">
        <li v-for="reminder in done.items" :key="reminder.id">
          <ReminderRow :reminder="reminder" group="done" @open="openDialog(reminder)" @remove="remove.mutate(reminder.id)" />
        </li>
      </ul>
    </Card>
    <ReminderDialog v-model:open="dialogOpen" :reminder="editing" />
  </div>
</template>
