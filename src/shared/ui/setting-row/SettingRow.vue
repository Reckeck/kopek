<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'

/**
 * One line of a settings-like list (the rule editor's «Событие ›», the filter's «Счёт ›»): the name on the left, the
 * value and `›` on the right, the trigger of a picker. It is always one line of one height (owner, Q87): a long value
 * ends in «…» with the whole of it (or the longer `full`, a wallet with its parent) in `title`, so picking another value never moves the rows below or the `›`.
 * A list row is content, not a control of the size scale (`control-size`): its 44 px line is the list's rhythm.
 * `muted`: the value is a placeholder («Выбрать»). `invalid` paints it red. Attributes go to the button.
 */
const props = defineProps<{ label: string; value: string; full?: string; muted?: boolean; invalid?: boolean; disabled?: boolean }>()
</script>

<template>
  <Button
    type="button"
    variant="row"
    data-setting-row
    :disabled="props.disabled"
    :aria-invalid="props.invalid || undefined"
    :class="
      cn(
        'h-11 min-w-0 justify-between gap-3 rounded-none py-0 text-left text-body font-normal data-[state=open]:bg-transparent',
        interactiveVariants({ kind: 'row', bleed: true }),
        props.invalid && 'text-destructive',
      )
    "
  >
    <span class="shrink-0 text-muted-foreground" data-setting-row-label>{{ props.label }}</span>
    <span
      class="ml-auto min-w-0 truncate text-right font-medium"
      :class="props.muted ? 'text-muted-foreground' : 'text-foreground'"
      :title="props.full || props.value"
      data-setting-row-value
    >
      {{ props.value }}
    </span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
  </Button>
</template>
