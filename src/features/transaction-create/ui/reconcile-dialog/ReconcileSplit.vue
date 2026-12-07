<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import type { FormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import { byUsage, CategorySelect, useFrequentCategory } from '@/entities/category'
import { Money, MoneyInput } from '@/entities/currency'

import { emptySplitRow, minorDigits, type SplitRow, splitRest, spreadSplit } from '../../lib/reconcile-split'

/**
 * «Разложить по тратам» of a reconcile (owner 07.12): rows of a category and its amount, «+ Категория» adds one and
 * the cross removes it. The rows not typed into share the shortfall equally; a typed amount stays, the others share
 * what it leaves. «Осталось разложить» says what is not laid out yet; the messages show once a save was tried (rule 13).
 */
const props = defineProps<{ total: string; currency: string; form: FormValidation }>()
const rows = defineModel<SplitRow[]>({ required: true })
const { t } = useI18n()

const categories = useCategories()
const usage = useFrequentCategory(() => 'payment').usage
const options = computed(() => byUsage(categoryOptions(categories.data.value, t, ['daily', 'fixed', 'savings']), usage.value))
const digits = computed(() => minorDigits(props.currency))
const rest = computed(() => splitRest(props.total, rows.value))
const unsettled = computed(() => Number(rest.value) !== 0)

const spread = (next: SplitRow[]) => {
  rows.value = spreadSplit(props.total, next, digits.value)
}
watch(() => [props.total, digits.value], () => spread(rows.value), { immediate: true })

function pick(index: number, category: string) {
  spread(rows.value.map((row, at) => (at === index ? { ...row, category } : row)))
}
function type(index: number, amount: string) {
  if (rows.value[index]?.amount === amount) return
  spread(rows.value.map((row, at) => (at === index ? { ...row, amount, manual: true } : row)))
}
const add = () => spread([...rows.value, emptySplitRow()])
const remove = (index: number) => spread(rows.value.filter((_row, at) => at !== index))
</script>

<template>
  <div class="grid gap-2" data-reconcile-split>
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b border-border pb-2 md:grid-cols-[minmax(0,1fr)_11rem_auto] md:border-b-0 md:pb-0"
      data-reconcile-split-row
    >
      <FormField class="col-span-2 min-w-0 md:col-span-1" :error="props.form.error(`splitCategory${index}`)">
        <CategorySelect
          :model-value="row.category"
          :options="options"
          :row-label="t('reconcile.splitCategory')"
          :invalid="Boolean(props.form.error(`splitCategory${index}`))"
          @update:model-value="pick(index, $event)"
        />
      </FormField>
      <FormField class="min-w-0" :error="props.form.error(`splitAmount${index}`)">
        <MoneyInput
          :id="`reconcile-split-amount-${index}`"
          :amount="row.amount"
          :currency="props.currency"
          fixed
          :calculator="false"
          :invalid="Boolean(props.form.error(`splitAmount${index}`))"
          :aria-label="t('reconcile.splitAmount')"
          @update:amount="type(index, $event)"
        />
      </FormField>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        :disabled="rows.length < 2"
        :aria-label="t('reconcile.splitRemove')"
        data-reconcile-split-remove
        @click="remove(index)"
      >
        <X />
      </Button>
    </div>
    <div class="flex min-h-8 flex-wrap items-center justify-between gap-x-3 text-sm">
      <Button type="button" variant="ghost" size="sm" class="-ml-3" data-reconcile-split-add @click="add">
        <Plus />{{ t('reconcile.splitAdd') }}
      </Button>
      <span v-if="unsettled" class="text-muted-foreground" data-reconcile-split-rest>
        {{ t('reconcile.splitRest') }} <Money :amount="rest" :currency="props.currency" />
      </span>
    </div>
    <p v-if="props.form.error('splitRest')" class="text-sm text-destructive" data-reconcile-split-error>
      {{ props.form.error('splitRest') }}
    </p>
  </div>
</template>
