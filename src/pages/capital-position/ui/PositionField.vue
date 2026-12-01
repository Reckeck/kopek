<script setup lang="ts">
/** Field row of a position card (boards 383915, 384058): the label muted at the left, the figure at the right, a hairline under. */
const props = defineProps<{ label: string }>()
</script>

<template>
  <div class="flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm">
    <span class="min-w-0 text-muted-foreground"><slot name="label">{{ props.label }}</slot></span>
    <span class="shrink-0 text-right font-medium tabular-nums"><slot /></span>
  </div>
</template>
