<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { PenLine } from 'lucide-vue-next'

import { IncomeAskCard } from '@/features/income-confirm'
import { InterestCheckDialog } from '@/features/interest-check'
import { SortOutSheet } from '@/features/transaction-sort-out'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { todoShown } from '../lib/home-level'
import { useHomeAreas } from '../model/use-home-areas'
import { TODO_ICON, todoEntity, todoRoute } from '../lib/todo'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'
import { useTaxDue } from '../model/use-tax-due'
import HomeExpectedTodo from './HomeExpectedTodo.vue'
import HomeRow from './HomeRow.vue'
import HomeTaxTodo from './HomeTaxTodo.vue'

/** «Нужно сделать · N» (board 459404): what waits for the person today, each row leads to where it is done. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const query = computed(() => props.home.summary)
/** The first three, then «И ещё N» in the card's head opens the rest in place (owner, 29.11: hidden questions were out of reach). */
const HOME_TODOS = 3
const expanded = ref(false)
const areas = useHomeAreas()
const fetched = computed(() => query.value.data.value?.todos ?? [])
const allTodos = computed(() => fetched.value.filter((todo) => todoShown(todo.kind, areas.value)))
const todos = computed(() => (expanded.value ? allTodos.value : allTodos.value.slice(0, HOME_TODOS)))
/** Operations still without a category: one more row, «разобрать за минуту», opening the filtered list. */
const uncategorized = computed(() => props.home.uncategorized.data.value?.total ?? 0)
/** Planned and in-transit money to answer (BQ7): before the rest, each counted. */
const expected = computed(() => props.home.expectedTodo.value)
/** A tax deadline within a week (T135): one more card, first. */
const tax = useTaxDue().todo
const extra = computed(() => expected.value.length + (uncategorized.value > 0 ? 1 : 0) + (tax.value ? 1 : 0))
const total = computed(() => (query.value.data.value?.todos_total ?? 0) - (fetched.value.length - allTodos.value.length) + extra.value)
const shown = computed(() => todos.value.length + extra.value)
/** A question is for its day; an unpaid bill is past its pay day, as the «Ближайший платёж» tile says; the rest are until. */
const dateKey = (kind: TodayTodoKind) =>
  kind === 'question' ? 'backdate.forDay' : kind === 'utility_overdue' ? 'homeScreen.summary.overdue' : 'homeScreen.summary.until'
/** «разобрать за минуту»: the sheet of board 373155 over Home, one operation at a time. */
const sorting = ref(false)
/** Q110 «Проценты … — верно?»: the row asks over Home instead of leading away. */
const checking = ref<TodayTodo | null>(null)
const checkOpen = computed({
  get: () => checking.value !== null,
  set: (isOpen: boolean) => {
    if (!isOpen) checking.value = null
  },
})
</script>

<template>
  <Card v-if="query.isPending.value || shown" flush class="overflow-hidden" data-tour="home-tasks">
    <HomeCardHeader :title="t('homeScreen.todo.title', { count: total })">
      <template v-if="!query.isPending.value && total > shown" #action>
        <Button variant="ghost" size="sm" class="-my-1 shrink-0 font-normal text-muted-foreground" data-home-todo-more @click="expanded = true">
          {{ t('home.tasks.more', { count: total - shown }) }}
        </Button>
      </template>
    </HomeCardHeader>
    <SectionState :loading="query.isPending.value" :error="query.error.value" :rows="2" @retry="query.refetch()">
      <div class="divide-y divide-border">
        <HomeTaxTodo />
        <HomeExpectedTodo v-for="item in expected" :key="item.id" :item="item" :title="props.home.expectedTitle(item)" />
        <template v-for="todo in todos" :key="`${todo.kind}:${todo.source_id}:${todo.date}`">
          <IncomeAskCard v-if="todo.kind === 'distribution' && todo.ask" :todo="todo" data-home-todo />
          <HomeRow
            v-else-if="todo.kind === 'interest_check'"
            :title="t('home.tasks.todo.interest_check', { name: todo.title })"
            :subtitle="todo.date ? formatDayMonth(todo.date) : undefined"
            :icon="TODO_ICON[todo.kind]"
            :entity="todoEntity(todo)"
            action
            data-home-todo
            data-home-interest-check
            @open="checking = todo"
          />
          <HomeRow
            v-else
            :title="t(`home.tasks.todo.${todo.kind}`, { name: todo.title })"
            :subtitle="todo.date ? t(dateKey(todo.kind), { date: formatDayMonth(todo.date) }) : undefined"
            :icon="TODO_ICON[todo.kind]"
            :tone="todo.kind === 'utility_overdue' ? 'negative' : 'ink'"
            :to="todoRoute(todo)"
            :entity="todoEntity(todo)"
            :open-row="todo.kind !== 'reminder'"
            data-home-todo
            :data-home-todo-overdue="todo.kind === 'utility_overdue' || undefined"
          >
            <template v-if="todo.amount" #value>≈ <Money :amount="Math.abs(Number(todo.amount))" :decimals="0" /></template>
          </HomeRow>
        </template>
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
    </SectionState>
    <SortOutSheet v-model:open="sorting" />
    <InterestCheckDialog v-if="checking" v-model:open="checkOpen" :store-id="checking.source_id" :name="checking.title" />
  </Card>
</template>
