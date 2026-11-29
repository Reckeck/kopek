<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bell, X } from 'lucide-vue-next'

import { localDay } from '@/shared/lib/datetime'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'

/**
 * «Вернуть до 1 декабря ×» (board 849307): the debt's due date as an ink pill with a bell, which also sets the reminder;
 * «×» takes it off. Without a date it is an outline pill «Срок возврата».
 */
const props = defineProps<{ id?: string }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const label = computed(() => (model.value ? t('peopleScreen.debtSheet.dueOn', { date: formatDayMonth(`${model.value}T12:00:00`) }) : ''))
</script>

<template>
  <span class="inline-flex max-w-full items-center rounded-full" :class="model && 'bg-primary text-primary-foreground'" data-debt-due>
    <DateTimePicker
      :id="props.id"
      :model-value="model"
      chip
      mode="date"
      :min="localDay()"
      :icon="Bell"
      :label="label"
      :placeholder="t('peopleScreen.debtSheet.due')"
      @update:model-value="model = $event ?? ''"
      :class="model ? 'border-transparent bg-transparent pr-1 text-primary-foreground hover:bg-transparent hover:text-primary-foreground' : 'bg-card font-medium text-foreground'"
    />
    <Button
      v-if="model"
      type="button"
      variant="ghost"
      size="icon-xs"
      class="mr-2 rounded-full text-primary-foreground hover:bg-transparent hover:text-primary-foreground"
      :aria-label="t('peopleScreen.debtSheet.dueClear')"
      data-debt-due-clear
      @click="model = ''"
    >
      <X class="size-4" />
    </Button>
  </span>
</template>
