<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type ChartRange, type ChartSpan, formatChartSpan, isPeriod } from '@/shared/lib/chart-span'
import { activeLocale } from '@/shared/lib/locale'
import { useIsPhone } from '@/shared/lib/phone'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import { Popover, PopoverAnchor, PopoverContent } from '@/shared/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import ChartPeriodPanel from './ChartPeriodPanel.vue'
import type { ChartRangeItem } from './chart-span.types'

/**
 * A chart's range switch: its presets (1М · 3М · 1Г · Всё), then «Период…», which opens the shared month grid with the
 * period's first and last day (a popover on a computer, a bottom sheet on a phone). A picked period lights that item and reads as its label: «12 мар – 4 июн».
 * `attr` names the data attribute each item carries with its value (tests and tours find them by it).
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{ items: ChartRangeItem[]; size?: 'sm' | 'default'; itemClass?: string; label: string; attr?: string }>(),
  { size: 'default', itemClass: 'px-3', attr: 'data-range' },
)
const range = defineModel<ChartRange<string>>({ required: true })
const { t } = useI18n()
const isPhone = useIsPhone()
const open = ref(false)

const PERIOD = 'period'
const lit = computed(() => (isPeriod(range.value) ? PERIOD : range.value))
const periodLabel = computed(() => (isPeriod(range.value) ? formatChartSpan(range.value, activeLocale.value) : t('chartSpan.period')))
const days = computed<ChartSpan | null>({
  get: () => (isPeriod(range.value) ? range.value : null),
  set: (value) => {
    if (value) range.value = value
  },
})

function pick(value: unknown) {
  if (typeof value === 'string' && value && value !== PERIOD) range.value = value
}
</script>

<template>
  <Popover :open="open && !isPhone" @update:open="open = $event">
    <PopoverAnchor as-child>
      <ToggleGroup
        :model-value="lit"
        type="single"
        variant="segmented"
        :size="props.size"
        :spacing="1"
        :aria-label="props.label"
        v-bind="$attrs"
        data-range-switch
        @update:model-value="pick"
      >
        <ToggleGroupItem v-for="item in props.items" :key="item.value" :value="item.value" :class="props.itemClass" v-bind="{ [props.attr]: item.value }">
          {{ item.label }}
        </ToggleGroupItem>
        <ToggleGroupItem :value="PERIOD" :class="props.itemClass" v-bind="{ [props.attr]: PERIOD }" data-chart-period @click="open = true">
          {{ periodLabel }}
        </ToggleGroupItem>
      </ToggleGroup>
    </PopoverAnchor>
    <PopoverContent class="w-auto p-0" align="end">
      <ChartPeriodPanel v-model="days" @done="open = false" />
    </PopoverContent>
  </Popover>
  <Drawer v-if="isPhone" :open="open" @update:open="open = $event">
    <DrawerContent class="gap-1 px-2 pt-2 pb-5">
      <DrawerTitle class="px-2 text-[17px] font-semibold">{{ t('chartSpan.pickPeriod') }}</DrawerTitle>
      <ChartPeriodPanel v-model="days" touch class="mx-auto" @done="open = false" />
    </DrawerContent>
  </Drawer>
</template>
