<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Calendar, ChevronDown, Check } from 'lucide-vue-next'

import { formatMonthKey } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { type MonthRange, PERIOD_PRESETS, type PeriodPreset, currentMonth, presetOf, presetRange, stepRange } from '@/shared/lib/period'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { CONTROL_HEIGHT } from '@/shared/ui/control-size'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { interactiveVariants, TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'
import MonthPanel from './MonthPanel.vue'
import RangeSwitch from './RangeSwitch.vue'
import { canStepRange } from './period-bounds'
import { RANGE_PRESETS } from './range-presets'
import type { PeriodPickerProps } from './period-picker.types'

/**
 * The period chip of a section: ‹ `October 2026` ›. The arrows step by the
 * period's own length; the chip opens the quick periods and the month grid (a
 * popover on a computer, a bottom sheet on a phone). The grid edits a draft,
 * `Done` applies it; a quick period applies at once. On a phone the chip
 * alone, 40px tall with a calendar mark (Money 1 · 1): the sheet picks the period.
 */
const props = withDefaults(defineProps<PeriodPickerProps>(), { triggerClass: undefined, look: 'field', size: 'default', label: undefined })
const chip = computed(() => props.look === 'chip')
const heading = computed(() => props.look === 'title')
const range = defineModel<MonthRange>({ required: true })

const { t } = useI18n()
const phone = useIsPhone()
/** ‹ › step the period: only beside the outline field on a desktop. */
const arrows = computed(() => !phone.value && props.look === 'field')
const open = ref(false)
const draft = ref<MonthRange>({ ...range.value })
watch(open, (value) => {
  if (value) draft.value = { ...range.value }
})

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const short = (key: string) => formatMonthKey(key, { month: 'short', year: 'numeric' })
/** `October 2026`, a quick period's name, or `Nov 2025 — Oct 2026`. */
function label(value: MonthRange): string {
  if (value.from === value.to && chip.value && value.from.startsWith(currentMonth().slice(0, 4))) return capital(formatMonthKey(value.from, { month: 'long' }))
  if (value.from === value.to) return capital(formatMonthKey(value.from, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, ''))
  const preset = presetOf(value)
  if (preset) return t(`period.preset.${preset}`)
  return `${short(value.from)} — ${short(value.to)}`
}
const active = computed(() => presetOf(open.value ? draft.value : range.value))
const chipPresets = PERIOD_PRESETS.filter((preset) => !RANGE_PRESETS.includes(preset))
const atEnd = computed(() => range.value.to >= currentMonth() || !canStepRange(range.value, 1))
const atStart = computed(() => !canStepRange(range.value, -1))

function choose(preset: PeriodPreset) {
  range.value = presetRange(preset)
  open.value = false
}
function apply() {
  range.value = { ...draft.value }
  open.value = false
}
function reset() {
  draft.value = { ...props.defaultRange }
}
const CARD = interactiveVariants({ kind: 'card' })
const TRIGGER = cn(
  CARD,
  'flex min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm data-[state=open]:ring-2 data-[state=open]:ring-ring/40',
)
const TITLE_TRIGGER = cn(TEXT_LINK_UNDERLINE, 'flex min-w-0 items-center rounded-md text-base font-semibold')
const CHIP_TRIGGER = cn(
  CARD,
  'flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium data-[state=open]:ring-2 data-[state=open]:ring-ring/40',
)
/** The trigger of each look (an outline field, a round chip, a heading) at its height: the picked size, 40 px on a phone. */
const lookTrigger = computed(() =>
  cn({ field: TRIGGER, chip: CHIP_TRIGGER, title: TITLE_TRIGGER }[props.look], CONTROL_HEIGHT[phone.value ? 'default' : props.size]),
)
const arrowSize = computed(() => (props.size === 'sm' ? 'icon-sm' : 'icon'))
</script>

<template>
  <div class="flex min-w-0 items-center gap-2" data-period-picker>
    <Button v-if="arrows" variant="outline" :size="arrowSize" :aria-label="t('period.prev')" :disabled="atStart" @click="range = stepRange(range, -1)">‹</Button>
    <Popover v-if="!phone" v-model:open="open">
      <PopoverTrigger as-child>
        <button
          type="button"
          :class="cn(lookTrigger, props.look === 'field' ? (props.triggerClass ?? 'w-[170px]') : props.triggerClass)"
          data-period-trigger
        >
          <Calendar v-if="chip" class="size-5 shrink-0 text-muted-foreground" />
          <span class="min-w-0 flex-1 truncate text-left">{{ props.label ?? label(range) }}</span>
          <ChevronDown v-if="!chip && !heading" class="size-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" :collision-padding="16" class="flex w-auto max-w-(--reka-popover-content-available-width) p-0" data-period-popover>
        <div class="flex w-[190px] shrink-0 flex-col border-r border-border p-1.5">
          <button
            v-for="preset in PERIOD_PRESETS"
            :key="preset"
            type="button"
            :class="cn(interactiveVariants({ kind: 'row' }), 'flex items-center justify-between rounded-md px-2.5 py-2 text-left text-sm', active === preset && 'bg-muted')"
            @click="choose(preset)"
          >
            <span>{{ t(`period.preset.${preset}`) }}</span>
            <Check v-if="active === preset" class="size-4" />
          </button>
        </div>
        <div class="grid w-[20.5rem] min-w-0 gap-3 p-3">
          <MonthPanel v-model="draft" />
          <div class="flex items-center gap-2 border-t border-border pt-2.5 text-sm">
            <Button variant="outline" size="sm" class="text-muted-foreground" @click="reset">{{ t('period.reset') }}</Button>
            <span class="flex-1" />
            <Button size="sm" @click="apply">{{ t('period.done') }}</Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
    <template v-else>
      <button type="button" :class="cn(lookTrigger, props.look !== 'field' && props.triggerClass)" data-period-trigger @click="open = true">
        <Calendar v-if="!heading" :class="chip ? 'size-5' : 'size-4'" class="shrink-0 text-muted-foreground" />
        <span class="truncate">{{ props.label ?? label(range) }}</span>
      </button>
      <Drawer v-model:open="open">
        <DrawerContent class="gap-3 px-4 pt-2 pb-5" data-period-popover>
          <div class="flex items-center">
            <DrawerTitle class="flex-1 text-[17px] font-semibold">{{ t('period.title') }}</DrawerTitle>
            <Button variant="link" size="sm" class="px-0" @click="reset">{{ t('period.reset') }}</Button>
          </div>
          <RangeSwitch :model-value="active" class="w-full" @update:model-value="choose" />
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in chipPresets"
              :key="preset"
              type="button"
              :class="cn('h-8 rounded-full border px-3 text-sm', active === preset ? 'border-primary bg-primary text-primary-foreground' : 'border-border')"
              @click="choose(preset)"
            >
              {{ t(`period.preset.${preset}`) }}
            </button>
          </div>
          <MonthPanel v-model="draft" touch />
          <Button size="lg" @click="apply">{{ t('period.show', { period: label(draft) }) }}</Button>
        </DrawerContent>
      </Drawer>
    </template>
    <Button v-if="arrows" variant="outline" :size="arrowSize" :aria-label="t('period.next')" :disabled="atEnd" @click="range = stepRange(range, 1)">›</Button>
  </div>
</template>
