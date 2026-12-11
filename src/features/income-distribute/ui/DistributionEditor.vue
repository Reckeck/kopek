<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { useDistributionNames } from '@/entities/transaction'
import { useStoreTree } from '@/shared/api/queries'
import { decimalCmp } from '@/shared/lib/decimal'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import { MAX_SPLIT_ROWS, type SplitRow, emptyRow, fillRest, rowProblem, storeOf } from '../lib/split-rows'
import DistributionEditorRow from './DistributionEditorRow.vue'

/**
 * `DistributionEditor` (spec B10, B11, B15): the rows of an income's distribution — a sum or a share, and an own account
 * (an envelope or a goal row from a rule is kept as it is) — with what each resolves to (`preview`, the core's
 * `preview_distribution`), the badge «осталось разложить …» / «разложено полностью» / red «перебор», the chip «Остаток →
 * счёт», and the remainder that stays on the income's account last. `keepMin` («оставлять на карте не меньше») only
 * where the caller shows it (a rule, not quick add). Errors show once `tried`; the caller saves.
 */
const props = defineProps<{
  currency: string
  incomeStore: string
  preview: DistributionPreview | undefined
  tried: boolean
  /** Show «Оставлять на карте не меньше» (`keep_on_card_min`, a rule's field). */
  withKeepMin?: boolean
}>()
const rows = defineModel<SplitRow[]>('rows', { required: true })
const keepMin = defineModel<string>('keepMin', { default: '' })
const { t } = useI18n()
const names = useDistributionNames()

const tree = useStoreTree()
const nodes = computed(() =>
  flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.id !== props.incomeStore),
)
const over = computed(() => props.preview?.over ?? null)
const remainder = computed(() => props.preview?.remainder ?? null)
const full = computed(() => !over.value && remainder.value !== null && decimalCmp(remainder.value, '0') === 0)
const problems = computed(() => rows.value.map((row) => rowProblem(row, props.incomeStore)))

function patch(index: number, row: SplitRow) {
  rows.value = rows.value.map((item, at) => (at === index ? row : item))
}
function remove(index: number) {
  rows.value = rows.value.length > 1 ? rows.value.filter((_row, at) => at !== index) : [emptyRow()]
}
function add() {
  if (rows.value.length < MAX_SPLIT_ROWS) rows.value = [...rows.value, emptyRow()]
}
/** An envelope or a goal row from a rule: its name, read only. */
const fixedName = (row: SplitRow) =>
  storeOf(row) === null ? names.title({ kind: 'remainder', target: row.target, amount: '0', status: 'done' }) : ''

defineExpose({ problems })
</script>

<template>
  <div class="grid gap-4" data-distribution-editor>
    <div class="flex min-h-9 flex-wrap items-center gap-2">
      <Badge :variant="over ? 'destructive' : full ? 'success' : 'warning'" data-income-split-left>
        <i18n-t v-if="over" keypath="incomeSplit.over" tag="span">
          <template #amount><Money :amount="over" :currency="props.currency" :decimals="0" :convert="false" /></template>
        </i18n-t>
        <template v-else-if="full">{{ t('incomeSplit.full') }}</template>
        <i18n-t v-else-if="remainder" keypath="incomeSplit.left" tag="span">
          <template #amount><Money :amount="remainder" :currency="props.currency" :decimals="0" :convert="false" /></template>
        </i18n-t>
        <template v-else>{{ t('incomeSplit.pending') }}</template>
      </Badge>
      <Button
        type="button"
        variant="outline"
        size="chip"
        class="rounded-full"
        :disabled="!remainder || full || Boolean(over)"
        data-income-split-fill
        @click="rows = fillRest(rows, props.preview)"
      >
        {{ t('incomeSplit.fill') }}
      </Button>
    </div>
    <DistributionEditorRow
      v-for="(row, index) in rows"
      :key="index"
      :row="row"
      :index="index"
      :nodes="nodes"
      :currency="props.currency"
      :resolved="props.preview && !over ? props.preview.rows[index]?.amount : undefined"
      :problem="props.tried ? problems[index] : null"
      :fixed-name="fixedName(row)"
      @update:row="patch(index, $event)"
      @remove="remove(index)"
    />
    <Button v-if="rows.length < MAX_SPLIT_ROWS" type="button" variant="outline" class="justify-start gap-2" data-income-split-add @click="add">
      <Plus class="size-4" />{{ t('incomeSplit.add') }}
    </Button>
    <FormField v-if="props.withKeepMin" for="distribution-keep-min" :label="t('incomeSplit.keepMin')" :hint="t('incomeSplit.keepMinHint')">
      <MoneyInput id="distribution-keep-min" v-model:amount="keepMin" :currency="props.currency" fixed />
    </FormField>
    <p class="text-sm text-muted-foreground" data-income-split-rest>
      <template v-if="remainder && !over">
        {{ t('incomeSplit.stays') }} <Money :amount="remainder" :currency="props.currency" :decimals="0" :convert="false" />
      </template>
      <template v-else>{{ t('incomeSplit.staysHint') }}</template>
    </p>
    <p v-if="over" class="text-sm text-destructive" role="alert" data-income-split-over>
      <i18n-t keypath="incomeSplit.error.over" tag="span">
        <template #amount><Money :amount="over" :currency="props.currency" :decimals="0" :convert="false" /></template>
      </i18n-t>
    </p>
  </div>
</template>
