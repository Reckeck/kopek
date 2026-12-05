<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight, CircleAlert, Repeat, Target, TrendingUp, X } from 'lucide-vue-next'
import type { Component } from 'vue'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { actionText } from '../../lib/budget-page'

/**
 * One item of «Что сделать»: an icon by its code, the sentence made of its figures, one primary button and maybe a
 * secondary one, and «×» (hidden for this month). The buttons themselves are the page's: this row only says which was
 * pressed.
 */
const props = defineProps<{ action: BudgetAction; name: string; currency: string; primary: string; secondary?: string }>()
const emit = defineEmits<{ primary: []; secondary: []; dismiss: [] }>()
const { t } = useI18n()

const ICONS: Record<BudgetActionCode, Component> = {
  overspent: CircleAlert,
  forecast_over: ArrowUpRight,
  goal_behind: Target,
  recurring_unautomated: Repeat,
  growing_unlimited: TrendingUp,
}
const text = computed(() => actionText(props.action, props.name))
const slots = computed(() => Object.entries(text.value.parts))
</script>

<template>
  <li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-3 md:grid-cols-[auto_minmax(0,1fr)_auto_auto] md:items-center" :data-todo="props.action.code">
    <IconBadge :icon="ICONS[props.action.code]" size="md" />
    <div class="grid min-w-0 gap-0.5">
      <p class="text-sm font-medium">
        <i18n-t :keypath="text.titleKey" tag="span">
          <template v-for="[key, part] in slots" :key="key" #[key]>
            <Money v-if="part.kind === 'money'" :amount="part.value" :currency="props.currency" :decimals="0" />
            <template v-else>{{ part.value }}</template>
          </template>
        </i18n-t>
      </p>
      <p class="text-xs text-muted-foreground">
        <i18n-t :keypath="text.reasonKey" tag="span">
          <template v-for="[key, part] in slots" :key="key" #[key]>
            <Money v-if="part.kind === 'money'" :amount="part.value" :currency="props.currency" :decimals="0" />
            <template v-else>{{ part.value }}</template>
          </template>
        </i18n-t>
      </p>
    </div>
    <Button
      variant="ghost"
      size="icon-xs"
      class="col-start-3 row-start-1 shrink-0 md:col-start-4"
      :aria-label="t('budgetPage.todo.dismiss')"
      data-todo-dismiss
      @click="emit('dismiss')"
    >
      <X class="size-4" />
    </Button>
    <div class="col-span-2 col-start-2 row-start-2 flex flex-wrap gap-2 md:col-span-1 md:col-start-3 md:row-start-1" data-todo-buttons>
      <Button v-if="props.secondary" variant="outline" size="sm" data-todo-secondary @click="emit('secondary')">{{ props.secondary }}</Button>
      <Button size="sm" data-todo-primary @click="emit('primary')">{{ props.primary }}</Button>
    </div>
  </li>
</template>
