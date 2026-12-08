<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { Search, SlidersVertical } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { pluralForm } from '@/shared/lib/format'
import { type MonthRange, presetRange } from '@/shared/lib/period'
import { useIsPhone } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { activeFilterCount, emptyTxFilter } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { interactiveVariants } from '@/shared/ui/interactive'
import { dayPeriodLabel, filterMonths, monthsFilter } from './lib/filter-period'
import { useFilterDraft } from './model/use-filter-draft'
import { isFilterResult } from './lib/filter-result'
import { FilterPanel } from './ui/filter-panel'
import { ResultChips } from './ui/result-chips'
import { SaveFilterButton } from './ui/save-filter'
import type { TransactionFilterProps } from './transaction-filter.types'

/**
 * The Operations toolbar (boards 438602, 437738): on a phone the search field, then the chips
 * «Ноябрь · Все счета · Фильтр». The period and the wallet apply at once; «Фильтр» opens the
 * dialog (board 06 «Фильтр») that edits a draft of the whole filter but the search, applied by
 * `Show N`. `trail` sits at the row's end (export). The period starts at this month («Ноябрь»);
 * «Сбросить» returns there. A result (a search, a dialog condition) shows its conditions as chips instead.
 */
const props = withDefaults(defineProps<TransactionFilterProps>(), { idPrefix: 'tx-filter' })
defineSlots<{
  trail?(): unknown
  /** Beside the phone's search field (the page's way to the calendar). */
  'search-trail'?(): unknown
  /** The dialog's last rows: places the page leads to from the filter (bonuses, crypto). */
  links?(props: { close: () => void }): unknown
}>()
const filter = defineModel<TxFilter>({ required: true })

const { t, locale } = useI18n()
const phone = useIsPhone()
const open = ref(false)
const { draft, total, apply } = useFilterDraft(filter, open, () => ['text'])

// Typing does not refetch on every key.
const search = ref(filter.value.text ?? '')
watchDebounced(
  search,
  (value) => {
    filter.value = { ...filter.value, text: value.trim() || null }
  },
  { debounce: 300 },
)
watch(
  () => filter.value.text,
  (value) => {
    if ((value ?? '') !== search.value.trim()) search.value = value ?? ''
  },
)

const period = computed<MonthRange>({
  get: () => filterMonths(filter.value),
  set: (range) => {
    filter.value = { ...filter.value, ...monthsFilter(range) }
  },
})
const thisMonth = presetRange('thisMonth')
/** A period of days (a chart's «Операции за период») reads as its days on the chip. */
const days = computed(() => dayPeriodLabel(filter.value, locale.value) || undefined)

const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
/** The «Все счета» chip ticks several wallets, as the dialog's «Счета» line does (board 1084356). */
const scope = computed<StoreScope>({
  get: () => filter.value.scope,
  set: (next) => {
    filter.value = { ...filter.value, scope: next }
  },
})

/** A search or a dialog condition: the row shows the conditions as chips (boards 437954, 409535). */
const result = computed(() => isFilterResult(filter.value))
/** Conditions without a search (board 409005): a phone's row is the chips alone, «Фильтр · 2» last. */
const chart = computed(() => result.value && !filter.value.text?.trim())

/** What only the dialog sets (the period and the wallet have their chips): it marks «Фильтр». */
const inDialog = computed(() => {
  const { text: _text, scope: _scope, from: _from, to: _to, ...rest } = filter.value
  return activeFilterCount({ ...emptyTxFilter(), ...rest })
})
const applyLabel = computed(() =>
  total.value === undefined ? t('filter.show') : t(`filter.showOps.${pluralForm(total.value, locale.value)}`, { count: total.value }),
)

function clear() {
  draft.value = emptyTxFilter({ text: filter.value.text, ...monthsFilter(thisMonth) })
}
function show() {
  apply()
  open.value = false
}
</script>

<template>
  <div class="grid min-w-0 flex-1 gap-3" data-tx-filter>
    <div v-if="phone && !chart" class="flex items-center gap-2">
      <div class="relative min-w-0 flex-1">
        <Search class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          :id="`${props.idPrefix}-text`"
          v-model="search"
          type="search"
          class="rounded-xl border-0 bg-muted pr-3 pl-11 text-base"
          :placeholder="t('filter.searchPhone')"
          :aria-label="t('filter.search')"
        />
      </div>
      <slot name="search-trail" />
    </div>
    <div v-if="result" class="flex min-w-0 flex-wrap items-center gap-2">
      <ResultChips v-model="filter" :counted="phone && chart" @more="open = true" />
      <div v-if="$slots.trail" class="ms-auto flex items-center gap-2"><slot name="trail" /></div>
    </div>
    <div v-else class="flex min-w-0 flex-wrap items-center gap-2">
      <PeriodPicker v-model="period" :default-range="thisMonth" look="chip" size="sm" :label="days" />
      <StoreNodeSelect v-model:scope="scope" multiple :nodes="nodes" variant="chip" size="sm" :empty-label="t('filter.allStores')" :placeholder="t('filter.stores')" />
      <Button
        variant="bare"
        size="sm"
        :class="[interactiveVariants({ kind: 'card' }), 'relative gap-1.5 text-sm rounded-full border border-border bg-card px-3 font-medium']"
        :aria-expanded="open"
        data-filter-more
        @click="open = true"
      >
        <SlidersVertical class="size-5 text-muted-foreground" />
        {{ t('filter.title') }}
        <span v-if="inDialog" class="absolute top-1 right-1 size-2 rounded-full bg-destructive ring-2 ring-card" data-filter-dot />
        <span v-if="inDialog" class="sr-only">{{ t('filter.activeCount', { count: inDialog }) }}</span>
      </Button>
      <div v-if="$slots.trail" class="ms-auto flex items-center gap-2"><slot name="trail" /></div>
    </div>

    <Dialog :open="open" :title="t('filter.title')" size="sheet" overlay="tx-filter" plain @update:open="open = $event">
      <FilterPanel v-model="draft" :id-prefix="`${props.idPrefix}-more`">
        <template v-if="$slots.links" #links><slot name="links" :close="() => (open = false)" /></template>
      </FilterPanel>
      <template #footer>
        <!-- Board 1060266: «Показать N» wide with «Сбросить» on one line, «Сохранить фильтр» centred under them. -->
        <div class="grid w-full gap-2">
          <div class="flex gap-2">
            <Button size="lg" class="min-w-0 flex-1" data-filter-apply @click="show">{{ applyLabel }}</Button>
            <Button size="lg" variant="outline" class="shrink-0 px-5" data-filter-reset @click="clear">{{ t('period.reset') }}</Button>
          </div>
          <div class="flex justify-center"><SaveFilterButton :filter="draft" /></div>
        </div>
      </template>
    </Dialog>
  </div>
</template>
