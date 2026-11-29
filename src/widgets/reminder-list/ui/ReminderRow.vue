<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bell, ChevronRight, Shield, Trash2 } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { IconBadge } from '@/shared/ui/icon-badge'

import { type ReminderGroup, reminderTag, reminderWhen } from '../lib/reminder'

/**
 * A reminder in «Сегодня и скоро» (board 1030089): a bell (a shield for an insurance), what to do,
 * when and what it is about. The row opens the reminder; deleting asks first and shows on hover.
 */
const props = defineProps<{ reminder: Reminder; group: ReminderGroup }>()
const emit = defineEmits<{ open: []; remove: [] }>()
const { t } = useI18n()

const icon = computed(() => (props.reminder.source?.kind === 'vehicle_insurance' ? Shield : Bell))
</script>

<template>
  <!-- A right click (a long press on touch): «Открыть» opens the reminder, as the row does, then its card's actions. -->
  <EntityMenu :target="{ kind: 'reminder', id: props.reminder.id }" :title="props.reminder.text" :open="() => emit('open')">
  <div class="group flex items-center gap-1 pr-3 hover:bg-muted/50" :data-reminder-row="props.group">
    <Button
      variant="ghost"
      class="h-auto min-w-0 flex-1 justify-start gap-3 rounded-none py-2.5 pr-0 pl-4 text-left font-normal whitespace-normal hover:bg-transparent
        active:bg-transparent data-[state=open]:bg-transparent
        focus-visible:ring-inset focus-visible:ring-offset-0"
      :aria-label="t('reminder.edit')"
      @click="emit('open')"
    >
      <IconBadge :icon="icon" />
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base font-medium" :class="props.reminder.done && 'text-muted-foreground line-through'">{{ props.reminder.text }}</span>
        <span class="truncate text-sm" :class="props.group === 'overdue' ? 'text-destructive' : 'text-muted-foreground'">
          {{ reminderWhen(props.reminder) }} · {{ reminderTag(props.reminder) }}
        </span>
      </span>
    </Button>
    <ConfirmButton
      class="pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus-visible:opacity-100 data-armed:opacity-100 pointer-coarse:hidden"
      :label="t('reminder.delete')"
      :confirm-label="t('actions.confirmDelete')"
      @confirm="emit('remove')"
    >
      <Trash2 class="size-4" />
    </ConfirmButton>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
  </div>
  </EntityMenu>
</template>
