<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import { DAYS_IN_MONTH, nextDay } from './day-of-month-picker.lib'
import type { DayOfMonthPickerProps } from './day-of-month-picker.types'

/**
 * A day of the month (owner Q92): the field shows «5-е число», a tap opens the days 1–31 as a 7-column grid in the
 * shared calendar's look (a popover on a desktop, a bottom sheet on a phone; Esc and «Назад» close it). Arrows move
 * between days like a calendar (← → by one, ↑ ↓ by a week), Enter or a click picks.
 */
const props = withDefaults(defineProps<DayOfMonthPickerProps>(), { id: undefined, title: '', invalid: false, text: undefined, field: false })
/** `extra`: choices under the days (Q110 «в день открытия», «последний день»); `close` shuts the panel after a pick. */
defineSlots<{ extra?(props: { close: () => void }): unknown }>()
const model = defineModel<number | null>({ default: null })
const { t } = useI18n()
const open = ref(false)
const active = ref(1)
const grid = useTemplateRef<HTMLElement>('grid')

const value = computed(
  () => props.text ?? (model.value ? t('dayOfMonth.value', { day: model.value }) : t('dayOfMonth.placeholder')),
)

async function focusDay(day: number) {
  active.value = day
  await nextTick()
  grid.value?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus()
}
watch(open, (isOpen) => isOpen && void focusDay(model.value ?? 1))

function pick(day: number) {
  model.value = day
  open.value = false
}
function onKey(event: KeyboardEvent) {
  const day = nextDay(active.value, event.key)
  if (day === null) return
  event.preventDefault()
  void focusDay(day)
}
const TRIGGER = computed(() =>
  props.field ? 'w-full justify-between gap-2 px-3 font-normal' : 'h-9 justify-end gap-1 px-2 text-body font-medium',
)
const CELL =
  'h-10 min-w-0 rounded-md border border-transparent bg-muted/60 px-0 text-sm font-normal tabular-nums aria-selected:bg-primary aria-selected:text-primary-foreground'
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.title || t('dayOfMonth.title')" overlay="day-of-month" width="w-80">
    <template #trigger>
      <Button
        :id="props.id"
        type="button"
        :variant="props.field ? 'outline' : 'ghost'"
        :class="cn(TRIGGER, !model && !props.text && 'text-muted-foreground', props.invalid && 'text-destructive')"
        :aria-invalid="props.invalid || undefined"
        data-day-of-month
      >
        {{ value }}
        <ChevronDown class="size-4 shrink-0 text-tertiary" aria-hidden="true" />
      </Button>
    </template>
    <div ref="grid" class="grid grid-cols-7 gap-1 p-1" role="listbox" :aria-label="props.title || t('dayOfMonth.title')" data-day-grid @keydown="onKey">
      <Button
        v-for="day in DAYS_IN_MONTH"
        :key="day"
        type="button"
        variant="ghost"
        role="option"
        :class="CELL"
        :tabindex="day === active ? 0 : -1"
        :aria-selected="day === model"
        :data-day="day"
        @focus="active = day"
        @click="pick(day)"
      >
        {{ day }}
      </Button>
    </div>
    <div v-if="$slots.extra" class="grid gap-1 border-t border-border p-1 pt-2" data-day-extra>
      <slot name="extra" :close="() => (open = false)" />
    </div>
  </AdaptivePanel>
</template>
