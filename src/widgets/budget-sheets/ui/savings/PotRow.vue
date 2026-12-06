<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { potGoalId, potLines, potStatus } from '../../lib/savings-view'

/**
 * A pot of «Копилки» (budget rework 5.4): its name and how far it is — the fund in months, a pot with a target in
 * percent and its date, a pot without one «без цели»; then a line and a bar per currency (a currency's percent is its
 * own, no rate moves it), what the plan gives it this month, and its actions.
 */
const props = defineProps<{ pot: SavingsPot; currency: string }>()
const emit = defineEmits<{ topUp: []; edit: [] }>()
const { t } = useI18n()

const name = computed(() => (props.pot.kind === 'fund' ? t('pots.fund') : props.pot.name))
const status = computed(() => potStatus(props.pot))
const goalId = computed(() => potGoalId(props.pot))
const lines = computed(() => potLines(props.pot, props.currency))
const planned = computed(() => Number(props.pot.month_planned) > 0)
const statusText = computed(() => {
  const now = status.value
  if (now.kind === 'fund') return t('pots.status.fund', { months: formatQuantity(now.months, 1), target: now.target })
  if (now.kind === 'plain') return t('pots.status.plain')
  const by = now.deadline ? t('pots.status.by', { month: t(`budgetScreen.toMonth.${now.deadline.month}`, { year: now.deadline.year }) }) : ''
  return by ? `${now.pct} % · ${by}` : `${now.pct} %`
})
</script>

<template>
  <div class="grid gap-2 py-3.5" :data-pot="pot.key" :data-pot-kind="pot.kind">
    <div class="flex items-baseline justify-between gap-3">
      <RouterLink
        v-if="goalId"
        :to="{ name: 'money-goal', params: { id: goalId } }"
        class="min-w-0 truncate text-base font-semibold hover:underline"
        data-goal-row
      >
        {{ name }}
      </RouterLink>
      <span v-else class="min-w-0 truncate text-base font-semibold">{{ name }}</span>
      <span class="shrink-0 text-sm text-muted-foreground tabular-nums" data-pot-status>{{ statusText }}</span>
    </div>
    <div v-for="line in lines" :key="`${line.goal}:${line.currency}`" class="grid gap-1" :data-pot-line="line.currency" :data-pot-goal-line="line.goal || undefined">
      <p class="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span class="text-muted-foreground"><template v-if="line.goal">{{ t('pots.fundGoal.line') }} · </template><span class="uppercase">{{ line.currency }}</span></span>
        <i18n-t v-if="line.target" keypath="pots.of" tag="span">
          <template #saved><Money bare :amount="line.saved" :currency="line.currency" :decimals="0" /></template>
          <template #target><Money :amount="line.target" :currency="line.currency" :decimals="0" /></template>
        </i18n-t>
        <Money v-else :amount="line.saved" :currency="line.currency" :decimals="0" />
      </p>
      <ProgressBar v-if="line.pct !== null" :value="line.pct" size="sm" :label="`${name} · ${line.currency.toUpperCase()}`" />
    </div>
    <div class="flex min-h-9 items-center justify-between gap-3">
      <p class="min-w-0 text-xs text-muted-foreground tabular-nums" data-pot-month>
        <i18n-t v-if="planned" keypath="pots.month" tag="span">
          <template #amount><Money :amount="pot.month_planned" :currency="props.currency" :decimals="0" flow="income" /></template>
        </i18n-t>
        <template v-else>{{ t('pots.monthNone') }}</template>
      </p>
      <span class="flex shrink-0 gap-2">
        <Button v-if="goalId" variant="outline" size="sm" data-pot-top-up @click="emit('topUp')">{{ t('pots.topUp') }}</Button>
        <Button variant="outline" size="sm" data-pot-edit @click="emit('edit')">{{ t(pot.kind === 'envelope' ? 'pots.manage' : 'pots.edit') }}</Button>
      </span>
    </div>
  </div>
</template>
