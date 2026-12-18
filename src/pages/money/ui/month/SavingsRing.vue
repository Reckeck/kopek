<script setup lang="ts">
import { computed } from 'vue'

/** The ring «saved of plan»: `share` 0…1 of the circle filled, the per cent in its middle. */
const props = defineProps<{ share: number }>()
const filled = computed(() => Math.round(props.share * 100))
</script>

<template>
  <div class="relative grid size-14 shrink-0 place-items-center" data-savings-ring :data-share="filled">
    <svg class="absolute inset-0 size-full -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="fill-none stroke-muted" cx="18" cy="18" r="15.5" stroke-width="4" />
      <circle
        class="fill-none stroke-primary"
        cx="18"
        cy="18"
        r="15.5"
        stroke-width="4"
        stroke-linecap="round"
        pathLength="100"
        :stroke-dasharray="`${filled} 100`"
      />
    </svg>
    <span class="text-xs font-medium tabular-nums">{{ filled }}%</span>
  </div>
</template>
