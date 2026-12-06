<script setup lang="ts">
import { nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { drillTo } from '@/shared/lib/drill'
import { Card } from '@/shared/ui/card'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

import type { BudgetPage } from '../../model/use-budget-page'
import FlowGroup from './FlowGroup.vue'
import FlowSplitBar from './FlowSplitBar.vue'

/**
 * The month as one flow (budget rework W3): the income cut into its uses, then the same parts as groups that open in
 * place — income, mandatory, put aside, flexible, other — each "actual of planned". Operations without a rate are
 * not counted, and said so.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow }>()
const { t } = useI18n()

async function openGroup(kind: FlowGroupKind) {
  props.page.setOpen(kind, true)
  await nextTick()
  document.querySelector(`[data-flow-group="${kind}"]`)?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <Card class="min-w-0" data-month-flow data-tour="month-flow">
    <div class="grid min-w-0 gap-3">
      <FlowSplitBar :flow="props.flow" @open="openGroup" />
      <div class="grid min-w-0 gap-1" data-flow-groups data-tour="flow-groups">
        <FlowGroup v-for="group in props.flow.groups" :key="group.kind" :page="props.page" :flow="props.flow" :group="group" />
      </div>
      <p v-if="props.flow.skipped_no_rate" class="text-xs text-muted-foreground" data-flow-skipped>
        {{ t('monthFlow.skipped', { count: props.flow.skipped_no_rate }, props.flow.skipped_no_rate) }}
        <RouterLink :to="drillTo({ from: props.flow.month, unpriced: true })" :class="TEXT_LINK_UNDERLINE">{{ t('monthFlow.skippedLink') }}</RouterLink>
      </p>
    </div>
  </Card>
</template>
