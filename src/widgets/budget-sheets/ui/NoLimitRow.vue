<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useLimitSave } from '@/features/budget-edit'
import { Money } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'

import type { NoLimitRow } from '../model/use-limits-sheet'

/**
 * A category that spends without a limit (mockup «Без лимита»): what it usually spends and «Поставить N» that makes the
 * monthly limit of that sum (`create_budget`); a category with nothing to go by takes a typed sum instead. The grid is
 * `LimitRow`'s, whose last track holds the row menu; this row has none, so its control takes both tracks and ends at
 * the dialog's edge.
 */
const props = defineProps<{ row: NoLimitRow; currency: string }>()
const { t } = useI18n()
const typed = ref('')
const save = useLimitSave(() => undefined)

function create(limit: string) {
  if (!(Number(limit) > 0)) return
  save.mutate({
    before: null,
    name: props.row.name,
    input: { active: true, target: { category: props.row.key }, period: 'month', limit, currency: props.currency.toLowerCase(), warn: true },
  })
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)_9.5rem_2.5rem] items-center gap-3 py-2.5" :data-focus-row="props.row.key" data-no-limit-row>
    <div class="grid min-w-0 gap-0.5">
      <p class="truncate text-base font-medium">{{ props.row.name }}</p>
      <p v-if="props.row.usual" class="text-xs text-muted-foreground tabular-nums">
        <i18n-t keypath="budgetSheets.limits.usualMonthly" tag="span">
          <template #amount><Money :amount="String(props.row.usual)" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
      </p>
    </div>
    <Button v-if="props.row.usual" variant="outline" class="col-span-2 justify-self-end" :loading="save.isPending.value" data-limit-set @click="create(String(props.row.usual))">
      <i18n-t keypath="budgetSheets.limits.setTo" tag="span">
        <template #amount><Money :amount="String(props.row.usual)" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
    </Button>
    <AmountInput
      v-else
      v-model="typed"
      :decimals="2"
      :calculator="false"
      class="col-span-2 text-right"
      :aria-label="t('budgetSheets.limits.amount', { name: props.row.name })"
      data-limit-new
      @change="create(typed.trim())"
    >
      <template #suffix><span class="px-2 text-sm text-muted-foreground">{{ currencySymbol(props.currency) }}</span></template>
    </AmountInput>
  </div>
</template>
