<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'

/**
 * «на 30 сент. 2026» of «Капитал»: the day the figures are read at, picked in the shared calendar; «Сегодня» brings the
 * live figures back. Both stay in place (rule 17): «Сегодня» only goes quiet while the figures are live.
 */
const props = defineProps<{ date: string; today: string; live: boolean }>()
const emit = defineEmits<{ pick: [day: string | null]; reset: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-center gap-2" data-tour="capital-at" data-capital-at>
    <DateTimePicker
      :model-value="props.date"
      mode="date"
      chip
      size="sm"
      required
      :max="props.today"
      :label="t('capitalScreen.at.label', { date: formatDate(`${props.date}T12:00:00`) })"
      data-capital-at-pick
      @update:model-value="(day) => emit('pick', day || null)"
    />
    <Button
      type="button"
      variant="ghost"
      size="sm"
      :class="props.live && 'invisible'"
      :disabled="props.live"
      :tabindex="props.live ? -1 : undefined"
      data-capital-at-reset
      @click="emit('reset')"
    >
      {{ t('capitalScreen.at.today') }}
    </Button>
  </div>
</template>
