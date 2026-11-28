<script setup lang="ts">
/**
 * The rule in one plain sentence, on a muted plate under the rows (boards 485768, 484035). It keeps two lines'
 * height, so a short sentence that grows as the rows are picked does not push «Сохранить» down (Q67).
 */
const props = defineProps<{ text: string }>()
</script>

<template>
  <p class="min-h-[calc(2lh+--spacing(6))] rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed" aria-live="polite" data-tour="rule-summary">{{ props.text }}</p>
</template>
