<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChartPie } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

import type { MonthView } from '../../model/use-month-view'

/**
 * The month with no limits (boards 1047842, 400909): what the weeks so far cost, and the way to set limits. The boards
 * keep the place of the switch row above it empty (a 72 px gap and the 24 px column gap): `mt-24`.
 */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const pace = computed(() => props.view.pace.data.value)
const weeks = computed(() => Math.max(1, Math.round((pace.value?.day ?? 0) / 7)))
const perWeek = computed(() => {
  const spent = Number(pace.value?.spent.value ?? 0)
  return pace.value && spent > 0 ? (spent / Math.max(1, pace.value.day)) * 7 : null
})
</script>

<template>
  <EmptyState class="mt-24 border-transparent bg-transparent" :icon="ChartPie" :title="t('budgetScreen.noLimits')" data-month-empty>
    <template v-if="perWeek !== null" #description>
      <i18n-t keypath="budgetScreen.emptyPace" :plural="weeks">
        <template #count>{{ weeks }}</template>
        <template #amount><Money :amount="Math.round(perWeek)" :currency="pace?.currency" :decimals="0" /></template>
      </i18n-t>
    </template>
    <Button variant="outline" as-child>
      <RouterLink :to="{ name: 'money-plan' }">{{ t('budgetScreen.setLimits') }}</RouterLink>
    </Button>
  </EmptyState>
</template>
