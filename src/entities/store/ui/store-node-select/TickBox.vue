<script setup lang="ts">
import { Check } from 'lucide-vue-next'

/**
 * The tick box of a line in the several-wallets picker (board 1084356): drawn like the shared `Checkbox` but not a
 * control of its own — the whole line is the button and says `aria-pressed`, so no control sits inside another.
 */
const props = defineProps<{ on: boolean }>()
</script>

<template>
  <span
    class="grid size-5 shrink-0 place-items-center rounded-[6px] border-[1.5px]"
    :class="props.on ? 'border-primary bg-primary text-primary-foreground' : 'border-strong bg-card'"
    aria-hidden="true"
    data-tick-box
  >
    <Check v-if="props.on" class="size-3.5" />
  </span>
</template>
