<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { CategoryNode, CategorySection } from '@/entities/category'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import CategoryTableRow from './CategoryTableRow.vue'
import SectionRow from './SectionRow.vue'

/**
 * Every category of a desktop in one table (owner, 27.11): «Траты» and «Доходы» as groups, each under its head with
 * «Добавить ›»; the columns are the category, its kind, its mark, its rules and «⋯». A row picks the category for the
 * panel beside (`select`); the picked one is filled. Subcategories will nest under their row here.
 */
/** `narrow`: the panel is open beside it — the kind column steps aside (the panel names the kind). */
const props = defineProps<{ spend: CategoryNode[]; income: CategoryNode[]; picked: string | null; narrow?: boolean }>()
const emit = defineEmits<{ select: [key: string]; add: [group: CategoryGroup]; edit: [category: Category]; delete: [category: Category] }>()
const { t } = useI18n()

const SECTIONS: readonly { id: CategorySection; group: CategoryGroup }[] = [
  { id: 'spend', group: 'daily' },
  { id: 'income', group: 'income' },
]
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'
</script>

<template>
  <Card flush class="overflow-hidden" data-categories-table data-tour="categories-spend">
    <Table>
      <TableHeader>
        <TableRow class="hover:bg-transparent">
          <TableHead :class="[HEAD, 'w-[44%] pl-4']">{{ t('categoriesScreen.column.category') }}</TableHead>
          <TableHead v-if="!props.narrow" :class="[HEAD, 'w-[24%]']">{{ t('categoriesScreen.edit.kind') }}</TableHead>
          <TableHead :class="HEAD">{{ t('categoriesScreen.column.mark') }}</TableHead>
          <TableHead :class="[HEAD, 'w-20 text-right']">{{ t('categoriesScreen.tab.rules') }}</TableHead>
          <TableHead :class="[HEAD, 'w-12']"><span class="sr-only">{{ t('actions.more') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody v-for="section in SECTIONS" :key="section.id" :data-categories-section="section.id">
        <SectionRow :title="t(`categoriesScreen.${section.id}`)" :columns="props.narrow ? 4 : 5" @add="emit('add', section.group)" />
        <CategoryTableRow
          v-for="node in section.id === 'spend' ? props.spend : props.income"
          :key="node.category.key"
          :node="node"
          :picked="node.category.key === props.picked"
          :narrow="props.narrow"
          @select="emit('select', node.category.key)"
          @edit="emit('edit', node.category)"
          @delete="emit('delete', node.category)"
        />
      </TableBody>
    </Table>
  </Card>
</template>
