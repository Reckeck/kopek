<script setup lang="ts">
/** The head of a position card (Card · Header: title 16 Medium, 56 px tall). */
const props = defineProps<{ title: string }>()
</script>

<template>
  <div class="flex min-h-14 items-center px-4 pt-2">
    <h3 class="min-w-0 truncate text-base font-medium">{{ props.title }}</h3>
  </div>
</template>
