<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatMonthKey, formatQuantity } from '@/shared/lib/format'

import { afterRows } from '../../lib/plan-draft'

/**
 * «После применения» (budget rework 5.3): how the income is split — mandatory, put aside, flexible — and what a day
 * may spend, was → will be while the draft differs from the stored plan; then what the month's put-aside gives every
 * pot by the rule (budget rework W5b) — a goal with the month it is reached, the fund with the months it will cover.
 */
const props = defineProps<{ preview: PlanPreview }>()
const { t } = useI18n()
const rows = computed(() => afterRows(props.preview))
const changed = computed(() => props.preview.changed)
const month = (key: string | null) => (key ? formatMonthKey(key) : null)
</script>

<template>
  <section class="grid min-w-0 gap-2" data-plan-after data-tour="plan-after">
    <h3 class="flex items-baseline justify-between gap-3 text-sm font-medium">
      {{ changed ? t('budgetSheets.plan.after.title') : t('budgetSheets.plan.after.now') }}
      <span v-if="changed" class="text-xs font-normal text-muted-foreground">{{ t('budgetSheets.plan.after.wasWill') }}</span>
    </h3>
    <ul class="grid gap-1.5 text-sm tabular-nums">
      <li v-for="row in rows" :key="row.key" class="flex items-baseline justify-between gap-3" :data-plan-after-row="row.key" :data-changed="row.delta !== 0 || undefined">
        <span class="min-w-0 truncate" :class="row.key === 'per_day' ? 'font-medium' : 'text-muted-foreground'">{{ t(`budgetSheets.plan.after.${row.key}`) }}</span>
        <span class="flex shrink-0 items-baseline gap-1.5">
          <template v-if="row.delta !== 0">
            <Money class="text-muted-foreground" :amount="row.before" :currency="props.preview.currency" :decimals="0" />
            <ArrowRight class="size-3.5 self-center text-muted-foreground" aria-hidden="true" />
          </template>
          <Money class="font-medium" :amount="row.after" :currency="props.preview.currency" :decimals="0" />
        </span>
      </li>
    </ul>
    <ul v-if="props.preview.goals.length" class="grid gap-1.5 border-t border-border pt-2 text-sm" data-plan-goals>
      <li v-for="goal in props.preview.goals" :key="goal.pot" class="grid gap-0.5" data-plan-goal :data-plan-goal-pot="goal.pot">
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 truncate">{{ goal.pot === 'fund' ? t('pots.fund') : goal.name }}</span>
          <Money class="shrink-0 font-medium tabular-nums" :amount="goal.adds_after" :currency="goal.currency" :decimals="0" flow="income" />
        </span>
        <span v-if="goal.months_covered !== null" class="text-xs text-muted-foreground" data-plan-goal-months>
          {{ t('pots.rule.fundAfter', { months: formatQuantity(Number(goal.months_covered), 1) }) }}
        </span>
        <span v-else-if="month(goal.reach_after)" class="text-xs text-muted-foreground">
          {{ t('budgetSheets.plan.after.reach', { month: month(goal.reach_after) }) }}
          <template v-if="changed && goal.reach_before !== goal.reach_after && month(goal.reach_before)">
            · {{ t('budgetSheets.plan.after.reachWas', { month: month(goal.reach_before) }) }}
          </template>
        </span>
      </li>
    </ul>
    <p v-if="!changed" class="text-xs text-muted-foreground" data-plan-after-hint>{{ t('budgetSheets.plan.after.hint') }}</p>
  </section>
</template>
