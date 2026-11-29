<script setup lang="ts">
import { cn } from '@/shared/lib/utils'
import { TableCell, TableRow } from '@/shared/ui/table'

import CardHead from './CardHead.vue'

/**
 * A group's head inside a desktop table: «Траты» / «Доходы» / «Правила» across every column, with «Добавить ›». A
 * dragged subcategory dropped here becomes a category of its own (`dropTarget` marks it while it hovers).
 */
const props = defineProps<{ title: string; columns: number; dropTarget?: boolean }>()
const emit = defineEmits<{ add: [] }>()
</script>

<template>
  <TableRow :class="cn('hover:bg-transparent', props.dropTarget && 'bg-muted outline-2 -outline-offset-2 outline-ring')">
    <TableCell :colspan="props.columns" :class="cn('sticky top-7 z-sticky p-0', props.dropTarget ? 'bg-muted' : 'bg-card')">
      <CardHead :title="props.title" data-category-add @add="emit('add')" />
    </TableCell>
  </TableRow>
</template>
