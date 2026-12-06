<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatList } from '@/shared/lib/format'
import { Interactive } from '@/shared/ui/interactive'
import { Card } from '@/shared/ui/card'
import { Delta } from '@/shared/ui/delta'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { SectionState } from '@/shared/ui/section-state'

import { buildWhere } from '../lib/where'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

/** «Куда ушли деньги» (board 459404): the month against its limits, a tick at each limit, the overrun in red. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
const categories = useCategories()

const query = computed(() => props.home.budgets)
const where = computed(() => buildWhere(query.value.data.value ?? []))
/** A change under this many percent against last month reads as neutral (board: «+2 %» in a muted pill). */
const CALM_PCT = 5
/** The rows with their change against last month (`null` when that month had nothing). */
const label = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const rows = computed(() =>
  where.value.rows.map((row) => ({ ...row, name: label(row.category), change: props.home.categoryDelta.value.get(row.category) ?? null })),
)
const pct = (value: number) => `${Math.round(Math.abs(value))}\u00a0%`
const overText = computed(() => {
  const names = where.value.overNames.map((key) => `«${label(key)}»`)
  return names.length ? t('homeScreen.where.over', { names: formatList(names) }) : ''
})
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="where">
    <HomeCardHeader :title="t('homeScreen.where.title')" :link="t('homeScreen.links.report')" :to="{ name: 'money', query: { group: 'flexible' } }" linked-subtitle>
      <template v-if="where.total" #subtitle>
        <Money :amount="where.total.spent" :currency="where.total.currency" :decimals="0" />
        {{ t('homeScreen.where.of') }}
        <Money :amount="where.total.limit" :currency="where.total.currency" :decimals="0" />
        <template v-if="overText"> · {{ overText }}</template>
      </template>
    </HomeCardHeader>
    <SectionState
      compact
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!where.rows.length"
      :empty-title="t('homeScreen.where.empty')"
      :rows="3"
      @retry="query.refetch()"
    >
      <!-- Chart/Category bars 1108492: rows 12 apart; a head (14 name, Delta pill, 14 spent, 12 «из»), an 8 px rail, a 12 px limit tick. -->
      <ul class="grid gap-3 px-4 pt-1 pb-4">
        <!-- A right click on a category (a long press on touch): its card's actions — operations, Spending, a limit. -->
        <EntityMenu v-for="row in rows" :key="row.id" :target="{ kind: 'category', id: row.category }" :title="row.name">
        <!-- A row opens its category's month, as the same row of «Бюджет» (LINKS-AUDIT, Home). -->
        <li class="group/where relative grid gap-1" data-home-where-row>
          <Interactive as-child kind="overlay" class="-inset-x-2 -inset-y-1 w-auto rounded-md">
            <RouterLink :to="{ name: 'money-category', params: { key: row.category } }" :aria-label="row.name" data-home-where-open />
          </Interactive>
          <div class="pointer-events-none relative flex items-center gap-2 text-sm">
            <span class="min-w-0 truncate group-hover/where:underline">{{ row.name }}</span>
            <Delta v-if="row.change !== null" chip inverse :calm="CALM_PCT" :value="row.change" :text="pct(row.change)" />
            <span class="ml-auto shrink-0 tabular-nums">
              <Money :amount="row.spent" :currency="row.currency" :decimals="0" :class="row.over ? 'text-destructive' : ''" />
              <span class="ml-1.5 text-xs text-muted-foreground">
                {{ t('homeScreen.where.of') }} <Money :amount="row.limit" :currency="row.currency" :decimals="0" />
              </span>
            </span>
          </div>
          <div class="pointer-events-none relative my-0.5 h-2 rounded-full bg-muted" role="presentation">
            <div class="absolute inset-y-0 left-0 rounded-full bg-foreground" :class="row.overrun > 0 && 'rounded-r-none'" :style="{ width: `${row.fill}%` }" />
            <div
              v-if="row.overrun"
              class="absolute inset-y-0 rounded-r-full bg-destructive"
              :style="{ left: `${row.fill}%`, width: `${row.overrun}%` }"
            />
            <div class="absolute -inset-y-0.5 w-0.5 rounded-full bg-muted-foreground" :style="{ left: `calc(${row.marker}% - 1px)` }" />
          </div>
          <p v-if="row.over" class="text-xs text-destructive">
            {{ t('homeScreen.where.overBy') }} <Money :amount="row.spent - row.limit" :currency="row.currency" :decimals="0" />
          </p>
        </li>
        </EntityMenu>
      </ul>
    </SectionState>
  </Card>
</template>
