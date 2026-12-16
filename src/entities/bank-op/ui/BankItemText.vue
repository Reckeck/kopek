<script setup lang="ts">
import { computed } from 'vue'

/** The notification as the bank wrote it, without the title; the long form when the bank sent one. */
const props = defineProps<{ text: BankText }>()
const body = computed(() => props.text.big_text || props.text.text)
</script>

<template>
  <span class="line-clamp-4 text-sm break-words whitespace-pre-line text-muted-foreground" data-bank-text>{{ body }}</span>
</template>
