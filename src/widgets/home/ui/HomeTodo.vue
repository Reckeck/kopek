<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { PenLine } from 'lucide-vue-next'

import { SortOutSheet } from '@/features/transaction-sort-out'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { TODO_ICON, TODO_ROUTE, todoEntity } from '../lib/todo'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'
import HomeRow from './HomeRow.vue'

/** «Нужно сделать · N» (board 459404): what waits for the person today, each row leads to where it is done. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const query = computed(() => props.home.summary)
const todos = computed(() => query.value.data.value?.todos ?? [])
/** Operations still without a category: one more row, «разобрать за минуту», opening the filtered list. */
const uncategorized = computed(() => props.home.uncategorized.data.value?.total ?? 0)
const total = computed(() => (query.value.data.value?.todos_total ?? 0) + (uncategorized.value > 0 ? 1 : 0))
const shown = computed(() => todos.value.length + (uncategorized.value > 0 ? 1 : 0))
/** «разобрать за минуту»: the sheet of board 373155 over Home, one operation at a time. */
const sorting = ref(false)
</script>

<template>
  <Card v-if="query.isPending.value || shown" flush class="overflow-hidden" data-tour="home-tasks">
    <HomeCardHeader :title="t('homeScreen.todo.title', { count: total })" />
    <SectionState :loading="query.isPending.value" :error="query.error.value" :rows="2" @retry="query.refetch()">
      <div class="divide-y divide-border">
        <HomeRow
          v-for="todo in todos"
          :key="`${todo.kind}:${todo.source_id}:${todo.date}`"
          :title="t(`home.tasks.todo.${todo.kind}`, { name: todo.title })"
          :subtitle="todo.date ? t(todo.kind === 'question' ? 'backdate.forDay' : 'homeScreen.summary.until', { date: formatDayMonth(todo.date) }) : undefined"
          :icon="TODO_ICON[todo.kind]"
          :to="TODO_ROUTE[todo.kind]"
          :entity="todoEntity(todo)"
          :open-row="todo.kind !== 'reminder'"
          data-home-todo
        >
          <template v-if="todo.amount" #value>≈ <Money :amount="Math.abs(Number(todo.amount))" :decimals="0" /></template>
        </HomeRow>
        <HomeRow
          v-if="uncategorized > 0"
          :title="t('homeScreen.todo.uncategorized', uncategorized)"
          :subtitle="t('homeScreen.todo.uncategorizedHint')"
          :icon="PenLine"
          action
          data-home-todo
          data-home-sort-out
          @open="sorting = true"
        />
      </div>
      <p v-if="total > shown" class="border-t border-border px-4 py-2 text-xs text-muted-foreground">
        {{ t('home.tasks.more', { count: total - shown }) }}
      </p>
    </SectionState>
    <SortOutSheet v-model:open="sorting" />
  </Card>
</template>
