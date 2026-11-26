<script setup lang="ts">
/** The rule in one plain sentence, on a muted plate under the rows (boards 485768, 484035). */
const props = defineProps<{ text: string }>()
</script>

<template>
  <p class="rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed" aria-live="polite" data-tour="rule-summary">{{ props.text }}</p>
</template>
