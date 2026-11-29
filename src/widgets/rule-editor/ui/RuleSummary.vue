<script setup lang="ts">
/**
 * The rule in one plain sentence, on a muted plate under the rows (boards 485768, 484035). The plate is always three
 * lines high and the sentence stops there with «…» (the whole of it in `title`): a sentence that grows as the rows are
 * picked, a long name or amount never pushes «Сохранить» down (Q67, Q87).
 */
const props = defineProps<{ text: string }>()
</script>

<template>
  <p
    class="line-clamp-3 h-[calc(3lh+--spacing(6))] rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed"
    aria-live="polite"
    data-tour="rule-summary"
    :title="props.text"
  >{{ props.text }}
  </p>
</template>
