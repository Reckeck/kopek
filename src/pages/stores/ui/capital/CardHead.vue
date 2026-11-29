<script setup lang="ts">
/**
 * The head of a «Капитал» card (boards 441287, 441799: title 16 Medium, action 14 Medium with a chevron): «Счета ·
 * Добавить ›», «Крипто · 618 000 ₽ · Подробнее ›». The action is the owner's (`#action`: `CardLink` or a button).
 */
const props = defineProps<{ title?: string }>()
defineSlots<{ title?(): unknown; action?(): unknown }>()
</script>

<template>
  <div class="flex min-h-14 items-center justify-between gap-3 px-4 pt-2">
    <h3 class="min-w-0 truncate text-base font-medium"><slot name="title">{{ props.title }}</slot></h3>
    <slot name="action" />
  </div>
</template>
