<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { decimalCmp } from '@/shared/lib/decimal'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import { type IncomePartRow, MAX_PART_ROWS, emptyPart, fillLastPart, partsProblem, partsRest } from '../lib/income-parts'

/**
 * «Пришло частями» (board «Income to several accounts — Phone», spec B9): one income, several own accounts each with its
 * sum; the badge says «осталось разложить …» or «разложено полностью», «Остаток → счёт» puts the rest on the last row.
 * At most 20 rows (B15). The message shows once `tried`; the caller saves.
 */
const props = defineProps<{ total: string; currency: string; tried: boolean }>()
const rows = defineModel<IncomePartRow[]>({ required: true })
const { t } = useI18n()
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const rest = computed(() => partsRest(props.total, rows.value))
const full = computed(() => rest.value !== null && decimalCmp(rest.value, '0') === 0)
const problem = computed(() => partsProblem(props.total, rows.value))
const message = computed(() =>
  props.tried && problem.value ? t(`incomeParts.error.${problem.value}`, { max: MAX_PART_ROWS }) : undefined,
)

function patch(index: number, row: Partial<IncomePartRow>) {
  rows.value = rows.value.map((item, at) => (at === index ? { ...item, ...row } : item))
}
</script>

<template>
  <div class="grid gap-3" data-income-parts>
    <div class="flex min-h-9 flex-wrap items-center gap-2">
      <Badge :variant="full ? 'success' : 'warning'" data-income-parts-left>
        <template v-if="full">{{ t('incomeSplit.full') }}</template>
        <i18n-t v-else-if="rest !== null" keypath="incomeSplit.left" tag="span">
          <template #amount><Money :amount="rest" :currency="props.currency" :convert="false" /></template>
        </i18n-t>
      </Badge>
      <Button type="button" variant="outline" size="chip" class="rounded-full" data-income-parts-fill @click="rows = fillLastPart(props.total, rows)">
        {{ t('incomeSplit.fill') }}
      </Button>
    </div>
    <div v-for="(row, index) in rows" :key="index" class="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-center gap-2" data-income-part>
      <StoreNodeSelect
        :id="`income-part-store-${index}`"
        :model-value="row.storeId"
        :nodes="nodes"
        :placeholder="t('incomeSplit.store')"
        :invalid="props.tried && !row.storeId"
        class="w-full"
        @update:model-value="(value: string) => patch(index, { storeId: value })"
      />
      <MoneyInput
        :id="`income-part-amount-${index}`"
        :amount="row.amount"
        :currency="props.currency"
        fixed
        :calculator="false"
        :aria-label="t('incomeSplit.amount')"
        @update:amount="patch(index, { amount: $event })"
      />
      <Button type="button" variant="ghost" size="icon" :aria-label="t('incomeSplit.remove')" @click="rows = rows.filter((_row, at) => at !== index)">
        <X />
      </Button>
    </div>
    <Button v-if="rows.length < MAX_PART_ROWS" type="button" variant="ghost" size="sm" class="justify-self-start" data-income-part-add @click="rows = [...rows, emptyPart()]">
      <Plus />{{ t('incomeSplit.add') }}
    </Button>
    <p v-if="message" class="text-sm text-destructive" role="alert" data-income-parts-error>{{ message }}</p>
  </div>
</template>
