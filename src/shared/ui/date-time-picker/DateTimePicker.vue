<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, ChevronRight } from 'lucide-vue-next'

import { activeLocale } from '@/shared/lib/locale'
import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Scroller } from '@/shared/ui/scroller'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet'

import type { DateTimePickerProps } from './date-time-picker.types'
import DateTimePanel from './DateTimePanel.vue'
import { formatValue } from './date-value'

/**
 * A date, a date with time, or a month, picked from a calendar instead of the browser's own input
 * (which looks different on every system and ignores the app's language): a popover on a wide
 * screen, a bottom sheet on a phone. The model is the same string a native
 * `type="date|datetime-local|month"` input holds, so it drops in for one.
 * `id`, `aria-*` and `class` go to the trigger.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<DateTimePickerProps>(), {
  mode: 'date',
  placeholder: undefined,
  chip: false,
  size: 'default',
  min: undefined,
  max: undefined,
  icon: undefined,
  label: undefined,
  rowLabel: undefined,
  rowHint: undefined,
  presets: undefined,
  disabledDays: undefined,
  disabledNote: undefined,
})
const model = defineModel<string | null>({ default: '' })

const { t } = useI18n()
const attrs = useAttrs()
const open = ref(false)
const phone = useIsPhone()

const shown = computed(() => formatValue(props.mode, model.value ?? '', activeLocale.value))
const text = computed(() => (shown.value && props.label) || shown.value || props.placeholder || t(`ui.pick.${props.mode}`))
/** A row also with an empty name: the name then stands outside, e.g. with its ⓘ (Q95). */
const row = computed(() => props.rowLabel !== undefined)
function pickPreset(value: string) {
  model.value = value
  open.value = false
}
/** A form's date field looks like an `Input`; a row and a chip keep their own look. */
const triggerVariant = computed(() => (row.value ? 'ghost' : props.chip ? 'outline' : 'field'))
const triggerClass = computed(() =>
  cn(
    row.value
      ? 'h-auto w-full justify-between gap-3 rounded-none px-0 py-3 font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent'
      : props.chip
        ? 'w-auto max-w-full justify-start gap-2 rounded-full px-3 text-sm font-normal'
        : 'justify-start',
    !shown.value && !row.value && 'text-muted-foreground',
    props.invalid && (row.value ? 'text-destructive' : 'border-destructive'),
    attrs.class as string,
  ),
)
</script>

<template>
  <Sheet v-if="phone" v-model:open="open">
    <SheetTrigger as-child>
      <Button :variant="triggerVariant" :size="props.size" :disabled="props.disabled" :aria-invalid="props.invalid || undefined" v-bind="attrs" :class="triggerClass">
        <template v-if="row">
          <span v-if="props.rowLabel" class="shrink-0 text-body text-muted-foreground">{{ props.rowLabel }}</span>
          <span v-if="props.rowHint" class="ml-auto grid min-w-0 text-right">
            <span class="truncate text-body font-medium">{{ shown || props.placeholder || t(`ui.pick.${props.mode}`) }}</span>
            <span class="truncate text-xs font-normal text-muted-foreground" data-date-row-hint>{{ props.rowHint }}</span>
          </span>
          <span v-else class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ shown || props.placeholder || t(`ui.pick.${props.mode}`) }}</span>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </template>
        <template v-else>
          <component :is="props.icon ?? CalendarDays" class="size-4 shrink-0" :class="!props.icon && 'text-muted-foreground'" />
          <span class="truncate">{{ text }}</span>
        </template>
      </Button>
    </SheetTrigger>
    <SheetContent side="bottom" overlay="date-time-picker" class="max-h-[85dvh] gap-3 px-4 pt-4" :aria-describedby="undefined">
      <SheetHeader class="p-0">
        <SheetTitle>{{ t(`ui.pick.${props.mode}`) }}</SheetTitle>
      </SheetHeader>
      <div v-if="props.presets?.length" class="flex flex-wrap gap-2" data-date-presets>
        <Button
          v-for="preset in props.presets"
          :key="preset.value"
          type="button"
          size="sm"
          variant="outline"
          :aria-pressed="preset.value === model"
          @click="pickPreset(preset.value)"
        >
          {{ preset.label }}
        </Button>
      </div>
      <Scroller class="min-h-0 flex-1">
      <DateTimePanel
        v-model="model"
        :mode="props.mode"
        :required="props.required"
        :min="props.min"
        :max="props.max"
        :disabled-days="props.disabledDays"
        :disabled-note="props.disabledNote"
        :time-id="String(attrs.id ?? 'dt')"
        @close="open = false"
      />
      </Scroller>
      <slot name="extra" :close="() => (open = false)" />
    </SheetContent>
  </Sheet>
  <Popover v-else v-model:open="open">
    <PopoverTrigger as-child>
      <Button :variant="triggerVariant" :size="props.size" :disabled="props.disabled" :aria-invalid="props.invalid || undefined" v-bind="attrs" :class="triggerClass">
        <template v-if="row">
          <span v-if="props.rowLabel" class="shrink-0 text-body text-muted-foreground">{{ props.rowLabel }}</span>
          <span v-if="props.rowHint" class="ml-auto grid min-w-0 text-right">
            <span class="truncate text-body font-medium">{{ shown || props.placeholder || t(`ui.pick.${props.mode}`) }}</span>
            <span class="truncate text-xs font-normal text-muted-foreground" data-date-row-hint>{{ props.rowHint }}</span>
          </span>
          <span v-else class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ shown || props.placeholder || t(`ui.pick.${props.mode}`) }}</span>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </template>
        <template v-else>
          <component :is="props.icon ?? CalendarDays" class="size-4 shrink-0" :class="!props.icon && 'text-muted-foreground'" />
          <span class="truncate">{{ text }}</span>
        </template>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-auto p-0">
      <div v-if="props.presets?.length" class="flex flex-wrap gap-2 px-3 pt-3" data-date-presets>
        <Button
          v-for="preset in props.presets"
          :key="preset.value"
          type="button"
          size="sm"
          variant="outline"
          :aria-pressed="preset.value === model"
          @click="pickPreset(preset.value)"
        >
          {{ preset.label }}
        </Button>
      </div>
      <DateTimePanel
        v-model="model"
        :mode="props.mode"
        :required="props.required"
        :min="props.min"
        :max="props.max"
        :disabled-days="props.disabledDays"
        :disabled-note="props.disabledNote"
        :time-id="String(attrs.id ?? 'dt')"
        @close="open = false"
      />
      <div v-if="$slots.extra" class="max-w-80 px-3 pb-3"><slot name="extra" :close="() => (open = false)" /></div>
    </PopoverContent>
  </Popover>
</template>
