<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { categoryKeyLabelOrDeleted } from '@/shared/lib/categories'
import { cn } from '@/shared/lib/utils'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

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
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'
const CELL = 'max-w-0 truncate py-2 text-sm'
</script>

<template>
  <Card flush class="overflow-hidden" data-rules-table data-tour="categories-rules">
    <Table>
      <TableHeader>
        <TableRow class="hover:bg-transparent">
          <TableHead :class="[HEAD, 'w-12 pl-4']">№</TableHead>
          <TableHead :class="[HEAD, 'w-[38%]']">{{ t('categoriesScreen.rule.pattern') }}</TableHead>
          <TableHead :class="HEAD">{{ t('categoriesScreen.rule.category') }}</TableHead>
          <TableHead :class="HEAD">{{ t('categoriesScreen.column.state') }}</TableHead>
          <TableHead :class="[HEAD, 'w-12']"><span class="sr-only">{{ t('actions.more') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <SectionRow :title="t('categoriesScreen.tab.rules')" :columns="5" @add="emit('add')" />
        <TableRow
          v-for="(rule, index) in props.rules"
          :key="rule.id"
          class="cursor-pointer hover:bg-transparent data-[state=selected]:bg-muted/60 pointer-fine:hover:bg-muted/40"
          :data-state="rule.id === props.picked ? 'selected' : undefined"
          :data-rule-row="rule.id"
          @click="emit('select', rule.id)"
        >
          <TableCell class="py-2 pl-4 text-sm tabular-nums text-muted-foreground">{{ index + 1 }}</TableCell>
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
          <TableCell :class="CELL">{{ categoryKeyLabelOrDeleted(rule.category, props.categories, t) }}</TableCell>
          <TableCell :class="[CELL, 'text-muted-foreground']">{{ t(rule.active ? 'categoriesScreen.rule.on' : 'categoriesScreen.rule.off') }}</TableCell>
          <TableCell class="w-12 py-2 pr-3" @click.stop>
            <ActionMenu :actions="actions(rule)" :label="t('categoriesScreen.rule.menu')" :sheet="{ title: `«${rule.pattern}»` }" />
          </TableCell>
        </TableRow>
        <TableRow v-if="!props.rules.length" class="hover:bg-transparent">
          <TableCell :colspan="5" class="px-4 py-6 text-center text-sm text-muted-foreground">{{ t('categoriesScreen.rule.emptyHint') }}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
