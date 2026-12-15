<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Money } from '@/entities/currency/@x/product'
import { formatQuantity, pluralForm } from '@/shared/lib/format'
import { EmptyState } from '@/shared/ui/empty-state'
import { PickerRow } from '@/shared/ui/picker-sheet'
import { PickerSearch } from '@/shared/ui/picker-search'
import { Scroller } from '@/shared/ui/scroller'

import { type ProductPick, enterRow } from '../../lib/suggestions'
import { useProductChoice } from '../../model/use-product-choice'
import type { ProductChoiceProps } from './product-choice.types'

/**
 * Choosing a product (purchase-items W4.3): the search line and the list right under it, full before anything is typed.
 * A row shows what was paid last time, for how much of it and how often it was bought; «Создать «…»» closes the list
 * when no row is the typed name. ↓ ↑ walk the rows, Enter in the search takes the best match. The owner gives the height:
 * the list scrolls under the search and never changes the window's size while it filters.
 */
const props = withDefaults(defineProps<ProductChoiceProps>(), { categoryId: undefined })
/** Kept by the owner, so a search left with «Назад» is still there. */
const search = defineModel<string>('search', { required: true })
const emit = defineEmits<{ pick: [pick: ProductPick] }>()
const { t, locale } = useI18n()
const choice = useProductChoice(search, () => props)

const root = useTemplateRef<HTMLElement>('root')
async function take(row: ProductSuggestion) {
  if (!choice.pending.value) emit('pick', await choice.pick(row))
}
async function create() {
  if (choice.create.value && !choice.pending.value) emit('pick', await choice.createTyped())
}
/** Enter never picks from an untouched list: it must be an answer to something typed. */
function onEnter() {
  const row = enterRow(search.value, choice.rows.value)
  if (row) void take(row)
  else void create()
}
function navigate(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const stops = [...(root.value?.querySelectorAll<HTMLElement>('input, [data-product-list] button:not([disabled])') ?? [])]
  const next = stops[stops.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  event.preventDefault()
  next.focus()
}
const detail = (row: ProductSuggestion) =>
  [
    row.is_title_only ? t('product.oldTitle') : null,
    row.last_quantity ? `${formatQuantity(row.last_quantity)}${row.unit ? ` ${row.unit}` : ''}` : null,
    row.purchase_count
      ? t(`product.bought.${pluralForm(row.purchase_count, locale.value)}`, { count: row.purchase_count })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <fieldset ref="root" class="m-0 flex min-h-0 min-w-0 flex-col gap-1 border-0 p-0" data-product-choice @keydown="navigate">
    <PickerSearch v-model="search" :label="t('product.choose.search')" class="shrink-0" @keydown.enter.prevent="onEnter" />
    <Scroller class="-mx-2 min-h-0 flex-1 overscroll-contain" data-product-list>
      <PickerRow
        v-for="row in choice.rows.value"
        :key="row.product_id ?? `title:${row.name}`"
        :title="row.name"
        :subtitle="detail(row)"
        data-product-suggestion
        @click="take(row)"
      >
        <template v-if="row.last_price" #amount><Money :amount="row.last_price" :currency="props.currency" /></template>
      </PickerRow>
      <PickerRow
        v-if="choice.create.value || choice.searching.value"
        :title="choice.create.value ? t('product.create', { name: search.trim() }) : t('product.searching')"
        :disabled="!choice.create.value"
        :class="!choice.create.value && 'text-muted-foreground'"
        :data-product-create="choice.create.value || undefined"
        :data-product-searching="!choice.create.value || undefined"
        @click="create"
      >
        <template #icon><Plus :class="!choice.create.value && 'invisible'" /></template>
      </PickerRow>
      <EmptyState
        v-if="choice.answered.value && !choice.rows.value.length && !search.trim()"
        :title="t('product.choose.emptyTitle')"
        :description="t('product.choose.emptyHint')"
      />
    </Scroller>
  </fieldset>
</template>
