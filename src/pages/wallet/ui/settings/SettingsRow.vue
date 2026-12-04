<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'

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
    :class="
      cn(
        'h-auto justify-between gap-3 py-3 text-sm font-normal data-[state=open]:bg-transparent hover:text-foreground disabled:opacity-100',
        interactiveVariants({ kind: 'row', bleed: true }),
      )
    "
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
