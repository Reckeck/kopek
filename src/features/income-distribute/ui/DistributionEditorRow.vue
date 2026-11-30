<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Tabs } from '@/shared/ui/tabs'

import { type RowProblem, type SplitRow, storeOf } from '../lib/split-rows'

/** One row of `DistributionEditor`: sum or share («₽ / %»), the value, the account, what it resolves to, «×». */
const props = defineProps<{
  row: SplitRow
  index: number
  nodes: StoreTreeNode[]
  currency: string
  resolved?: string
  problem: RowProblem | null
  /** The name of an envelope or a goal row, which is not edited here. */
  fixedName: string
}>()
const emit = defineEmits<{ 'update:row': [SplitRow]; remove: [] }>()
const { t } = useI18n()

const kinds = computed(() => [
  { value: 'sum', label: props.currency.toUpperCase() },
  { value: 'percent', label: '%' },
])
const store = computed(() => storeOf(props.row))
const storeError = computed(() =>
  props.problem === 'store' || props.problem === 'sameStore' ? t(`incomeSplit.error.${props.problem}`) : undefined,
)
const valueError = computed(() =>
  props.problem === 'amount' || props.problem === 'percent' ? t(`incomeSplit.error.${props.problem}`) : undefined,
)
const update = (change: Partial<SplitRow>) => emit('update:row', { ...props.row, ...change })
</script>

<template>
  <div class="grid gap-2 border-b border-border pb-4" data-income-split-row>
    <div class="flex items-start gap-2">
      <FormField
        v-if="store !== null"
        :for="`income-split-store-${props.index}`"
        :label="t('incomeSplit.store')"
        required
        :error="storeError"
        class="min-w-0 flex-1"
      >
        <StoreNodeSelect
          :id="`income-split-store-${props.index}`"
          :model-value="store"
          :nodes="props.nodes"
          class="w-full"
          @update:model-value="(value: string) => update({ target: { store: { id: value } } })"
        />
      </FormField>
      <p v-else class="min-w-0 flex-1 truncate py-2 text-sm font-medium" data-income-split-fixed>{{ props.fixedName }}</p>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="mt-6 shrink-0 text-muted-foreground"
        :aria-label="t('incomeSplit.remove')"
        data-income-split-remove
        @click="emit('remove')"
      >
        <X class="size-4" />
      </Button>
    </div>
    <div class="flex items-end gap-2">
      <FormField
        :for="`income-split-amount-${props.index}`"
        :label="t(props.row.kind === 'sum' ? 'incomeSplit.amount' : 'incomeSplit.percent')"
        required
        :error="valueError"
        class="min-w-0 flex-1"
      >
        <MoneyInput
          v-if="props.row.kind === 'sum'"
          :id="`income-split-amount-${props.index}`"
          :amount="props.row.value"
          :currency="props.currency"
          fixed
          :invalid="Boolean(valueError)"
          @update:amount="(value: string) => update({ value })"
        />
        <Input
          v-else
          :id="`income-split-amount-${props.index}`"
          :model-value="props.row.value"
          type="text"
          inputmode="decimal"
          :aria-invalid="Boolean(valueError) || undefined"
          @update:model-value="(value: string | number) => update({ value: String(value) })"
        />
      </FormField>
      <Tabs
        :model-value="props.row.kind"
        :tabs="kinds"
        look="segmented"
        class="mb-0.5 shrink-0"
        :data-income-split-kind="props.index"
        @update:model-value="(value: string) => update({ kind: value as SplitRow['kind'], value: '' })"
      />
    </div>
    <p class="min-h-5 text-xs text-muted-foreground" data-income-split-resolved>
      <template v-if="props.resolved">= <Money :amount="props.resolved" :currency="props.currency" :decimals="0" :convert="false" /></template>
    </p>
  </div>
</template>
