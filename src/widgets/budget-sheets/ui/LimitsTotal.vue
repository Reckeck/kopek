<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { budgetInputOf, useLimitSave } from '@/features/budget-edit'
import { Money } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'

import PaceBar from './PaceBar.vue'

/**
 * The head of «Лимиты» (mockup): the month's flexible total — the «All spending» limit, edited right here — with the pace
 * bar of what is spent against it, «распределено по лимитам N · свободно M». Without a total limit the sum of the limits
 * stands in, with «Задать общий лимит» to make one.
 */
const props = defineProps<{
  total: { budget: Budget; status: BudgetStatus | null } | null
  limits: { limit: number; spent: number; currency: string } | null
  free: number | null
  pace: number
  suggested: number
  currency: string
}>()
const { t } = useI18n()
const save = useLimitSave(() => undefined)
const value = ref(props.total?.budget.limit ?? '')
watch(
  () => props.total?.budget.limit,
  (limit) => (value.value = limit ?? ''),
)
const spent = computed(() => Number(props.total?.status?.spent ?? props.limits?.spent ?? 0))
const cap = computed(() => Number(props.total?.budget.limit ?? props.limits?.limit ?? 0))
const share = computed(() => (cap.value > 0 ? (spent.value / cap.value) * 100 : 0))
const unit = computed(() => props.total?.budget.currency ?? props.limits?.currency ?? props.currency)

function commit() {
  const current = props.total?.budget
  const next = value.value.trim()
  if (!current) return
  if (!(Number(next) > 0)) {
    value.value = current.limit
    return
  }
  if (Number(next) === Number(current.limit)) return
  save.mutate({ before: current, base: current, name: t('budget.targetKind.total'), input: { ...budgetInputOf(current), limit: next } })
}
function createTotal() {
  save.mutate({
    before: null,
    name: t('budget.targetKind.total'),
    input: { active: true, target: 'total', period: 'month', limit: String(props.suggested), currency: props.currency.toLowerCase(), warn: true },
  })
}
</script>

<template>
  <section v-if="props.total || props.limits" class="grid gap-2 rounded-xl bg-muted p-3.5" data-limits-total>
    <div class="flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>{{ props.total ? t('budgetSheets.limits.flexible') : t('budgetSheets.limits.flexibleLimits') }}</span>
      <AmountInput
        v-if="props.total"
        v-model="value"
        :decimals="2"
        :calculator="false"
        class="w-36 text-right"
        :aria-label="t('budgetSheets.limits.flexible')"
        data-limit-total-amount
        @change="commit"
      >
        <template #suffix><span class="px-2 text-sm text-muted-foreground">{{ currencySymbol(unit) }}</span></template>
      </AmountInput>
      <Money v-else class="text-base font-semibold text-foreground" :amount="String(cap)" :currency="unit" :decimals="0" />
    </div>
    <PaceBar :value="Math.min(100, share)" :tone="share > 100 ? 'destructive' : 'primary'" :pace="props.pace" :label="t('budgetSheets.limits.flexible')" />
    <p class="flex items-baseline justify-between gap-3 text-sm text-muted-foreground tabular-nums">
      <i18n-t v-if="props.limits" keypath="budgetSheets.limits.set" tag="span">
        <template #amount><Money :amount="String(props.limits.limit)" :currency="props.limits.currency" :decimals="0" /></template>
      </i18n-t>
      <span v-else />
      <template v-if="props.free !== null">
        <i18n-t v-if="props.free >= 0" keypath="budgetSheets.limits.free" tag="b" class="font-semibold text-foreground" data-limits-free>
          <template #amount><Money :amount="String(props.free)" :currency="unit" :decimals="0" /></template>
        </i18n-t>
        <i18n-t v-else keypath="budgetSheets.limits.overSet" tag="b" class="font-semibold text-destructive" data-limits-free>
          <template #amount><Money :amount="String(-props.free)" :currency="unit" :decimals="0" /></template>
        </i18n-t>
      </template>
    </p>
    <Button v-if="!props.total && props.suggested > 0" variant="outline" size="sm" :loading="save.isPending.value" data-limit-total-set @click="createTotal">
      {{ t('budgetSheets.limits.setTotal') }}
    </Button>
  </section>
</template>
