<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * One row of the account settings (board 1025421, «Общее» and «Опасная зона»): the label on the
 * left, the value and a chevron on the right, a hairline under it. The row is the button that opens
 * its sheet, so it can be a picker's trigger. `tone="destructive"` paints the value red
 * («только пустой»); `fixed` is a value that cannot be changed here: no chevron, no click. `swatch` is a colour dot
 * before the value («Цвет и заметка»). The `value` slot takes a value with a sum in it (`<Money>`, «Объект › Покупка»).
 */
const props = defineProps<{ label: string; value?: string; tone?: 'destructive'; disabled?: boolean; fixed?: boolean; swatch?: string }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    :disabled="props.disabled || props.fixed"
    class="h-auto w-full justify-between gap-3 rounded-none px-0 py-3 text-sm font-normal
      hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent hover:text-foreground disabled:opacity-100"
  >
    <span class="shrink-0 truncate text-muted-foreground">{{ props.label }}</span>
    <span class="flex min-w-0 items-center gap-2">
      <span v-if="props.swatch" class="size-3 shrink-0 rounded-full" :style="{ backgroundColor: props.swatch }" data-settings-swatch />
      <span
        v-if="props.value || $slots.value"
        class="truncate font-medium"
        :class="props.tone === 'destructive' ? 'text-destructive' : 'text-foreground'"
      >
        <slot name="value">{{ props.value }}</slot>
      </span>
      <ChevronRight v-if="!props.fixed" class="size-4.5 shrink-0 text-muted-foreground" />
    </span>
  </Button>
</template>
