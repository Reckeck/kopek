<script setup lang="ts">
/** The head of an asset card (Card · Header: title 16 Medium, 56 px; the action — «Добавить ›» — is the owner's). */
const props = defineProps<{ title: string }>()
defineSlots<{ action?(): unknown }>()
</script>

<template>
  <div class="flex min-h-14 items-center justify-between gap-3 px-4 pt-2">
    <h3 class="min-w-0 truncate text-base font-medium">{{ props.title }}</h3>
    <slot name="action" />
  </div>
</template>
