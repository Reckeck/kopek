<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatList } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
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
const label = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const overText = computed(() => {
  const names = where.value.overNames.map((key) => `«${label(key)}»`)
  return names.length ? t('homeScreen.where.over', { names: formatList(names) }) : ''
})
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="where">
    <HomeCardHeader :title="t('homeScreen.where.title')" :link="t('homeScreen.links.report')" :to="{ name: 'money-where' }">
      <template v-if="where.total" #subtitle>
        <Money :amount="where.total.spent" :currency="where.total.currency" :decimals="0" />
        {{ t('homeScreen.where.of') }}
        <Money :amount="where.total.limit" :currency="where.total.currency" :decimals="0" />
        <template v-if="overText"> · {{ overText }}</template>
      </template>
    </HomeCardHeader>
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!where.rows.length"
      :empty-title="t('homeScreen.where.empty')"
      :rows="3"
      @retry="query.refetch()"
    >
      <ul class="grid gap-4 px-4 pt-1 pb-4">
        <li v-for="row in where.rows" :key="row.id" class="grid gap-1.5" data-home-where-row>
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <span class="min-w-0 truncate font-medium">{{ label(row.category) }}</span>
            <span class="shrink-0 tabular-nums">
              <Money :amount="row.spent" :currency="row.currency" :decimals="0" :class="row.over ? 'text-destructive' : ''" />
              <span class="text-xs text-muted-foreground">
                {{ t('homeScreen.where.of') }} <Money :amount="row.limit" :currency="row.currency" :decimals="0" />
              </span>
            </span>
          </div>
          <div class="relative h-1.5 rounded-full bg-muted" role="presentation">
            <div class="absolute inset-y-0 left-0 rounded-full bg-foreground" :style="{ width: `${row.fill}%` }" />
            <div
              v-if="row.overrun"
              class="absolute inset-y-0 rounded-r-full bg-destructive"
              :style="{ left: `${row.fill}%`, width: `${row.overrun}%` }"
            />
            <div class="absolute -inset-y-1 w-0.5 bg-foreground" :style="{ left: `calc(${row.marker}% - 1px)` }" />
          </div>
          <p v-if="row.over" class="text-xs text-destructive">
            {{ t('homeScreen.where.overBy') }} <Money :amount="row.spent - row.limit" :currency="row.currency" :decimals="0" />
          </p>
        </li>
      </ul>
    </SectionState>
  </Card>
</template>
