<script setup lang="ts">
import { cn } from '@/shared/lib/utils'

/** A line of the hero's figures: the label on the left, the value on the right; `sub` indents it, `rule` draws a line above. */
defineProps<{ label: string; sub?: boolean; rule?: boolean; tone?: string }>()
</script>

<template>
  <div :class="cn('flex justify-between gap-3', sub && 'pl-3', rule && 'border-t border-border pt-2')">
    <dt class="text-muted-foreground">{{ sub ? `· ${label}` : label }}</dt>
    <dd :class="cn('text-right', !sub && 'font-medium', tone)"><slot /></dd>
  </div>
</template>
