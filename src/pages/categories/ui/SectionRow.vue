<script setup lang="ts">
import { TableCell, TableRow } from '@/shared/ui/table'

import CardHead from './CardHead.vue'

/** A group's head inside a desktop table: «Траты» / «Доходы» / «Правила» across every column, with «Добавить ›». */
const props = defineProps<{ title: string; columns: number }>()
const emit = defineEmits<{ add: [] }>()
</script>

<template>
  <TableRow class="hover:bg-transparent">
    <TableCell :colspan="props.columns" class="p-0">
      <CardHead :title="props.title" data-category-add @add="emit('add')" />
    </TableCell>
  </TableRow>
</template>
