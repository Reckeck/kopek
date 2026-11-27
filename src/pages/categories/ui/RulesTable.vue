<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { categoryKeyLabelOrDeleted } from '@/shared/lib/categories'
import { useTableView } from '@/shared/lib/use-table-view'
import { cn } from '@/shared/lib/utils'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ColumnsMenu, SortHead } from '@/shared/ui/table-head'

import { useRuleActions } from '../model/use-rule-actions'
import SectionRow from './SectionRow.vue'

/**
 * Every rule of a desktop in one table, in the order they run (owner, 27.11): the place, the text, the category, on/off
 * and «⋯» (change, up, down, off, delete). A row picks the rule for the panel beside (`select`).
 */
const props = defineProps<{ rules: CategorizationRule[]; ids: string[]; categories: Category[] | undefined; picked: string | null }>()
const emit = defineEmits<{ select: [id: string]; add: []; edit: [rule: CategorizationRule] }>()
const { t } = useI18n()
const { actions } = useRuleActions(() => props.ids, (rule) => emit('edit', rule))
/** «№» (the place in the run order), the category and the state hide; the text is the name column. Sorting keeps «№» as it runs. */
const view = useTableView('rules', [{ id: 'no' }, { id: 'pattern', locked: true }, { id: 'category' }, { id: 'state' }])
const columnItems = computed(() => [
  { id: 'no', label: '№' },
  { id: 'pattern', label: t('categoriesScreen.rule.pattern'), locked: true },
  { id: 'category', label: t('categoriesScreen.rule.category') },
  { id: 'state', label: t('categoriesScreen.column.state') },
])
const span = computed(() => 2 + ['no', 'category', 'state'].filter((id) => view.isShown(id)).length)
const rows = computed(() => {
  const numbered = props.rules.map((rule, index) => ({ rule, no: index + 1 }))
  return view.sorted(numbered, {
    no: (row) => row.no,
    pattern: (row) => row.rule.pattern,
    category: (row) => categoryKeyLabelOrDeleted(row.rule.category, props.categories, t),
    state: (row) => (row.rule.active ? 0 : 1),
  })
})
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'
const CELL = 'max-w-0 truncate py-2 text-sm'
</script>

<template>
  <Card flush class="overflow-clip" data-rules-table data-tour="categories-rules">
    <Table container-class="overflow-visible">
      <TableHeader class="sticky -top-2 z-sticky bg-card">
        <TableRow class="hover:bg-transparent">
          <SortHead v-if="view.isShown('no')" label="№" :dir="view.dirOf('no')" :class="[HEAD, 'w-12 pl-4']" @sort="view.cycle('no')" />
          <SortHead
            :label="t('categoriesScreen.rule.pattern')"
            :dir="view.dirOf('pattern')"
            :class="[HEAD, 'w-[38%]', !view.isShown('no') && 'pl-4']"
            @sort="view.cycle('pattern')"
          >
            <template #trail><ColumnsMenu :columns="columnItems" :shown="view.isShown" @toggle="view.toggle" /></template>
          </SortHead>
          <SortHead v-if="view.isShown('category')" :label="t('categoriesScreen.rule.category')" :dir="view.dirOf('category')" :class="HEAD" @sort="view.cycle('category')" />
          <SortHead v-if="view.isShown('state')" :label="t('categoriesScreen.column.state')" :dir="view.dirOf('state')" :class="HEAD" @sort="view.cycle('state')" />
          <TableHead :class="[HEAD, 'w-12']"><span class="sr-only">{{ t('actions.more') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <SectionRow :title="t('categoriesScreen.tab.rules')" :columns="span" @add="emit('add')" />
        <TableRow
          v-for="{ rule, no } in rows"
          :key="rule.id"
          class="cursor-pointer hover:bg-transparent data-[state=selected]:bg-muted/60 pointer-fine:hover:bg-muted/40"
          :data-state="rule.id === props.picked ? 'selected' : undefined"
          :data-rule-row="rule.id"
          @click="emit('select', rule.id)"
        >
          <TableCell v-if="view.isShown('no')" class="py-2 pl-4 text-sm tabular-nums text-muted-foreground">{{ no }}</TableCell>
          <TableCell class="max-w-0 p-0">
            <Button
              variant="ghost"
              size="block"
              class="w-full rounded-none px-2 py-3 hover:bg-transparent active:bg-transparent"
              :aria-pressed="rule.id === props.picked"
              @click.stop="emit('select', rule.id)"
            >
              <span :class="cn('truncate text-base font-medium', !rule.active && 'text-muted-foreground')">«{{ rule.pattern }}»</span>
            </Button>
          </TableCell>
          <TableCell v-if="view.isShown('category')" :class="CELL">{{ categoryKeyLabelOrDeleted(rule.category, props.categories, t) }}</TableCell>
          <TableCell v-if="view.isShown('state')" :class="[CELL, 'text-muted-foreground']">
            {{ t(rule.active ? 'categoriesScreen.rule.on' : 'categoriesScreen.rule.off') }}
          </TableCell>
          <TableCell class="w-12 py-2 pr-3" @click.stop>
            <ActionMenu :actions="actions(rule)" :label="t('categoriesScreen.rule.menu')" :sheet="{ title: `«${rule.pattern}»` }" />
          </TableCell>
        </TableRow>
        <TableRow v-if="!props.rules.length" class="hover:bg-transparent">
          <TableCell :colspan="span" class="px-4 py-6 text-center text-sm text-muted-foreground">{{ t('categoriesScreen.rule.emptyHint') }}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
