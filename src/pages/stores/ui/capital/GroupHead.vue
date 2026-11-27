<script setup lang="ts">
import { Money } from '@/entities/currency'

/** Section header of the accounts card (boards 441287, 441799): the group's name and its sum, 13 px, muted. */
const props = defineProps<{ title: string; total: number; currency?: string; first?: boolean }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-3 pb-1 text-caption text-muted-foreground"
    :class="!props.first && 'border-t border-border'">
    <span class="truncate">{{ props.title }}</span>
    <span class="shrink-0 tabular-nums"><Money :amount="props.total" :currency="props.currency" :decimals="0" /></span>
  </div>
</template>
