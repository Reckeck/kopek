<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { SectionState } from '@/shared/ui/section-state'
import { Tabs } from '@/shared/ui/tabs'

import { type RuleLine, type RuleMode, lineOf, sharesTotal, withLine } from '../../lib/pot-rule'

/**
 * The put-aside rule of the plan (budget rework W5b): a line per pot — a percent of the month's put-aside or a fixed
 * sum a month (taken first). A blank line takes nothing; what no line takes stays unassigned. Part of the plan's draft:
 * the right side shows what every pot gets, nothing is stored until «Применить».
 */
const lines = defineModel<RuleLine[]>({ required: true })
const { t } = useI18n()
const savings = useQuery({ queryKey: ['savings'], queryFn: () => call<SavingsList>('list_savings') })
const pots = computed(() => savings.data.value?.pots ?? [])
const modes = computed(() => [
  { value: 'share', label: '%' },
  { value: 'fixed', label: currencySymbol(savings.data.value?.currency ?? '') },
])
const shares = computed(() => sharesTotal(lines.value))
const change = (pot: string, patch: Partial<Omit<RuleLine, 'pot'>>) => (lines.value = withLine(lines.value, pot, patch))
</script>

<template>
  <SectionState :loading="savings.isPending.value" :error="savings.error.value" skeleton="list" compact @retry="savings.refetch()">
    <p v-if="!pots.length" class="text-sm text-muted-foreground" data-plan-pots-none>{{ t('pots.rule.none') }}</p>
    <div v-else class="grid gap-2" data-plan-pots data-tour="plan-pots">
      <div
        v-for="pot in pots"
        :key="pot.key"
        class="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2"
        :data-plan-pot="pot.key"
      >
        <label :for="`plan-pot-${pot.key}`" class="min-w-0 truncate text-sm">{{ pot.kind === 'fund' ? t('pots.fund') : pot.name }}</label>
        <AmountInput
          :id="`plan-pot-${pot.key}`"
          :model-value="lineOf(lines, pot.key).value"
          :decimals="2"
          :calculator="false"
          placeholder="0"
          data-plan-pot-value
          @update:model-value="change(pot.key, { value: String($event ?? '') })"
        />
        <Tabs
          :model-value="lineOf(lines, pot.key).mode"
          :tabs="modes"
          look="segmented"
          :aria-label="t('pots.rule.mode')"
          data-plan-pot-mode
          @update:model-value="change(pot.key, { mode: $event as RuleMode })"
        />
      </div>
      <p class="text-xs text-muted-foreground tabular-nums" data-plan-pots-shares>{{ t('pots.rule.shares', { percent: shares }) }}</p>
    </div>
  </SectionState>
</template>
