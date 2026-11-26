<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { TODO_ICON, TODO_ROUTE } from '../lib/todo'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'
import HomeRow from './HomeRow.vue'

/** «Нужно сделать · N» (board 459404): what waits for the person today, each row leads to where it is done. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const query = computed(() => props.home.summary)
const todos = computed(() => query.value.data.value?.todos ?? [])
const total = computed(() => query.value.data.value?.todos_total ?? 0)
</script>

<template>
  <Card v-if="query.isPending.value || todos.length" flush class="overflow-hidden" data-tour="home-tasks">
    <HomeCardHeader :title="t('homeScreen.todo.title', { count: total })" />
    <SectionState :loading="query.isPending.value" :error="query.error.value" :rows="2" @retry="query.refetch()">
      <div class="divide-y divide-border border-t border-border">
        <HomeRow
          v-for="todo in todos"
          :key="`${todo.kind}:${todo.source_id}`"
          :title="t(`home.tasks.todo.${todo.kind}`, { name: todo.title })"
          :subtitle="todo.date ? t('homeScreen.summary.until', { date: formatDayMonth(todo.date) }) : undefined"
          :icon="TODO_ICON[todo.kind]"
          :to="{ name: TODO_ROUTE[todo.kind] }"
          data-home-todo
        >
          <template v-if="todo.amount" #value>≈ <Money :amount="Math.abs(Number(todo.amount))" :decimals="0" /></template>
        </HomeRow>
      </div>
      <p v-if="total > todos.length" class="border-t border-border px-4 py-2 text-xs text-muted-foreground">
        {{ t('home.tasks.more', { count: total - todos.length }) }}
      </p>
    </SectionState>
  </Card>
</template>
