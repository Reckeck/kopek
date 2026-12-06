<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Gauge, Rows3, Target } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import type { BudgetPage } from '../../model/use-budget-page'

/**
 * The month's three dialogs under its head (budget rework W2): «План месяца», «Лимиты», «Цели». An interim row: the
 * plan moves to the head of the flow in W3, the limits to the «Гибкие» group, the goals to «Накопления» in W5.
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const ACTIONS = [
  { id: 'plan', icon: Rows3 },
  { id: 'limits', icon: Gauge },
  { id: 'goals', icon: Target },
] as const
</script>

<template>
  <div class="grid min-w-0 grid-cols-3 gap-2 sm:flex sm:flex-wrap" data-budget-bar data-tour="budget-bar">
    <Button v-for="action in ACTIONS" :key="action.id" variant="outline" class="min-w-0 max-sm:px-2" :data-bar="action.id" @click="props.page.sheets.show(action.id)">
      <component :is="action.icon" class="text-muted-foreground max-sm:hidden" />
      {{ t(`budgetTabs.action.${action.id}`) }}
    </Button>
  </div>
</template>
