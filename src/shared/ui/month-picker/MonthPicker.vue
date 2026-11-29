<script setup lang="ts">
import { ref } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { MonthGrid } from '@/shared/ui/month-grid'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import type { MonthPickerProps } from './month-picker.types'

/**
 * One month as a heading that opens the year's twelve months on the shared month grid (a popover on a computer, a
 * bottom sheet on a phone, both 328 px of grid like the period picker's):
 * picking a month closes it, so does a second click on the heading, Esc and a click outside.
 * The model is the month, `YYYY-MM`.
 */
const props = withDefaults(defineProps<MonthPickerProps>(), { min: undefined, max: undefined })
const month = defineModel<string>({ required: true })
const open = ref(false)
const phone = useIsPhone()

function pick(value: string) {
  month.value = value
  open.value = false
}
const TRIGGER = 'h-9 min-w-0 px-1 text-base font-medium'
</script>

<template>
  <Popover v-if="!phone" v-model:open="open">
    <PopoverTrigger as-child>
      <Button variant="ghost" :class="TRIGGER" :aria-label="`${props.title}: ${props.label}`" data-month-picker-trigger>
        <span class="truncate">{{ props.label }}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-[20.5rem] p-3" data-month-picker>
      <MonthGrid :model-value="month" :min="props.min" :max="props.max" @pick="pick" />
    </PopoverContent>
  </Popover>
  <template v-else>
    <Button variant="ghost" :class="TRIGGER" :aria-label="`${props.title}: ${props.label}`" data-month-picker-trigger @click="open = !open">
      <span class="truncate">{{ props.label }}</span>
    </Button>
    <Drawer v-model:open="open">
      <DrawerContent class="gap-3 px-4 pt-2 pb-5" data-month-picker>
        <DrawerTitle class="w-full text-[17px] font-semibold">{{ props.title }}</DrawerTitle>
        <MonthGrid :model-value="month" :min="props.min" :max="props.max" touch @pick="pick" />
      </DrawerContent>
    </Drawer>
  </template>
</template>
