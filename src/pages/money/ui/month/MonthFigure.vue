<script setup lang="ts">
/** One figure of the month (board 439638): a label, the big number, a line under it. */
defineProps<{ label: string }>()
defineSlots<{ default(): unknown; note?(): unknown }>()
</script>

<template>
  <div class="grid min-w-0 gap-0.5">
    <p class="truncate text-sm text-muted-foreground">{{ label }}</p>
    <p class="figure truncate"><slot /></p>
    <p class="truncate text-sm font-medium text-muted-foreground"><slot name="note">&nbsp;</slot></p>
  </div>
</template>
