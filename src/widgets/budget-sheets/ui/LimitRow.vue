<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'

import LimitBar from './LimitBar.vue'
import { budgetInputOf, useBudgetDelete, useLimitSave } from '@/features/budget-edit'
import { Money } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { ActionMenu } from '@/shared/ui/action-menu'
import type { UiAction } from '@/shared/ui/context-menu'

import { evenPace } from '../lib/month-view'

/**
 * A limit of the sheet (mockup «Лимиты»): its name, what it spent and what the category usually spends, the pace bar
 * with the even-pace tick, and the sum edited in place — saved when the field is left. The last control, the «⋯» menu, takes the limit away.
 */
const props = defineProps<{ budget: Budget; status: BudgetStatus | null; name: string; usual: number | null; focusId: string }>()
const { t } = useI18n()
const value = ref(props.budget.limit)
watch(
  () => props.budget.limit,
  (limit) => (value.value = limit),
)
const save = useLimitSave(() => undefined)
const remove = useBudgetDelete()
const actions = computed<UiAction[]>(() => [
  {
    id: 'remove',
    label: t('budgetSheets.limits.remove'),
    icon: Trash2,
    destructive: true,
    run: () => remove.mutate({ budget: props.budget, name: props.name }),
  },
])

const pace = computed(() => (props.status ? evenPace(props.status.period_start, props.status.period_end) : undefined))
const note = computed(() => (props.budget.period === 'month' ? null : t(`budget.per.${props.budget.period}`)))

function commit() {
  const next = value.value.trim()
  if (!(Number(next) > 0)) {
    value.value = props.budget.limit
    return
  }
  if (Number(next) === Number(props.budget.limit)) return
  save.mutate({ before: props.budget, base: props.budget, name: props.name, input: { ...budgetInputOf(props.budget), limit: next } })
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)_9.5rem_2.5rem] items-center gap-3 py-2.5" :data-focus-row="props.focusId" data-limit-row>
    <div class="grid min-w-0 gap-1.5">
      <p class="truncate text-base font-medium">{{ props.name }}</p>
      <p class="text-xs text-muted-foreground tabular-nums">
        <i18n-t keypath="budgetSheets.limits.spent" tag="span">
          <template #amount><Money :amount="props.status?.spent ?? '0'" :currency="props.budget.currency" :decimals="0" /></template>
        </i18n-t>
        <template v-if="props.usual">
          ·
          <i18n-t keypath="budgetSheets.limits.usual" tag="span">
            <template #amount><Money :amount="String(props.usual)" :currency="props.budget.currency" :decimals="0" /></template>
          </i18n-t>
        </template>
        <template v-if="note"> · {{ note }}</template>
      </p>
      <LimitBar
        :spent="Number(props.status?.spent ?? 0)"
        :limit="Number(props.budget.limit)"
        :warn="props.budget.warn"
        :pace="pace"
        :label="props.name"
      />
    </div>
    <AmountInput
      v-model="value"
      :decimals="2"
      :calculator="false"
      class="text-right"
      :aria-label="t('budgetSheets.limits.amount', { name: props.name })"
      data-limit-amount
      @change="commit"
    >
      <template #suffix><span class="px-2 text-sm text-muted-foreground">{{ currencySymbol(props.budget.currency) }}</span></template>
    </AmountInput>
    <ActionMenu
      :actions="actions"
      :label="t('budgetSheets.limits.menu', { name: props.name })"
      :sheet="{ title: props.name }"
      class="justify-self-end"
      data-limit-menu
    />
  </div>
</template>
