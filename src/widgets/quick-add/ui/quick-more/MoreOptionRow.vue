<script setup lang="ts">
import { type Component, computed, ref } from 'vue'
import { Check, ChevronRight, Minus } from 'lucide-vue-next'

import { EDIT_ROW } from '@/features/transaction-create'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'
import { PickerAllRow } from '@/shared/ui/picker-all-row'

/** One choice of the list: the name and what tells it apart under it. */
export interface MoreOption {
  value: string
  label: string
  detail?: string
}

/**
 * A rare field of «Ещё» picked from a short list (the event and object pickers, boards 1082707,
 * 1083391): a line with the name and the chosen value; the sheet starts with «Не привязывать», then
 * each option with its icon, the chosen one ticked (rule 14: the project's own picker, not a select).
 */
const props = defineProps<{ id: string; label: string; options: MoreOption[]; noneLabel: string; icon: Component }>()
const model = defineModel<string>({ default: '' })
const open = ref(false)
const current = computed(() => props.options.find((option) => option.value === model.value))

function pick(value: string) {
  model.value = value
  open.value = false
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.label" :overlay="`quick-more-${props.id}`" show-title>
    <template #trigger>
      <Button :id="props.id" type="button" variant="ghost" :class="EDIT_ROW">
        <span class="shrink-0 text-body text-muted-foreground">{{ props.label }}</span>
        <span class="ml-auto min-w-0 truncate text-right text-body" :class="current ? 'font-medium' : 'text-muted-foreground'">
          {{ current?.label ?? props.noneLabel }}
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <PickerAllRow :label="props.noneLabel" :active="model === ''" :icon="Minus" @pick="pick('')" />
    <Button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start gap-3 px-1 py-2 text-left font-medium"
      :class="option.value === model && 'bg-accent'"
      :aria-pressed="option.value === model"
      @click="pick(option.value)"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
        <component :is="props.icon" aria-hidden="true" />
      </span>
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base">{{ option.label }}</span>
        <span v-if="option.detail" class="truncate text-xs font-normal text-muted-foreground">{{ option.detail }}</span>
      </span>
      <Check v-if="option.value === model" class="size-4 shrink-0" aria-hidden="true" />
    </Button>
  </AdaptivePanel>
</template>
