<script setup lang="ts">
import type { Component } from 'vue'
import { Layers } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * The «all / any» row at the top of a picker sheet: the same indent and round icon as the item rows under it, so the
 * first row does not read as a stray line of text. `compact`: the 36 px row (44 px on touch) of a dense picker (the wallet tree)
 * with a 24 px circle. The default slot goes on the right (a tick box). A list row is content, not a control of the
 * size scale (`control-size`): it keeps the height of the item rows under it.
 */
const props = withDefaults(defineProps<{ label: string; active: boolean; icon?: Component; compact?: boolean }>(), {
  icon: () => Layers,
  compact: false,
})
const emit = defineEmits<{ pick: [] }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="w-full justify-start text-left font-medium"
    :class="[props.compact ? 'h-9 gap-2 rounded-sm px-1.5 text-sm pointer-coarse:h-11' : 'h-auto gap-3 px-1 py-2 text-base', props.active && 'bg-accent']"
    :aria-pressed="props.active"
    data-picker-all
    @click="emit('pick')"
  >
    <span
      class="grid shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
      :class="props.compact ? 'size-6 [&_svg]:size-3.5' : 'size-10 [&_svg]:size-5'"
    >
      <component :is="props.icon" aria-hidden="true" />
    </span>
    <span class="truncate">{{ props.label }}</span>
    <!-- What stands on the right of the row: the tick box of a several-wallets picker (board 1084356). -->
    <span v-if="$slots.default" class="ms-auto flex shrink-0"><slot /></span>
  </Button>
</template>
