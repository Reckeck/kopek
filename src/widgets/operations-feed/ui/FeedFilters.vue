<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { Lock, Search } from 'lucide-vue-next'

import { FilterCategory, filterMonths, monthsFilter, useFilterChips } from '@/features/transaction-filter'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { type MonthRange, presetRange } from '@/shared/lib/period'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Input } from '@/shared/ui/input'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { type FeedFilterKind, type FeedScope, type FeedUserFilter, scopeFilter } from '../lib/feed-filter'

/**
 * The feed's filter row: what the page fixed as locked chips (no «×»), then the chips the user may narrow by — the
 * period, the category, the wallet — and the search. Everything applies at once and stays inside the widget.
 */
const props = defineProps<{ locked: FeedScope; offered: FeedFilterKind[]; idPrefix: string }>()
const user = defineModel<FeedUserFilter>({ required: true })
const { t } = useI18n()

const chipsOf = useFilterChips()
const lockedChips = computed(() => chipsOf(scopeFilter(props.locked)))
const has = (kind: FeedFilterKind) => props.offered.includes(kind)

const allTime = presetRange('all')
const period = computed<MonthRange>({
  get: () => filterMonths(user.value),
  set: (range) => (user.value = { ...user.value, ...monthsFilter(range) }),
})
const category = computed<string | null>({
  get: () => user.value.category,
  set: (next) => (user.value = { ...user.value, category: next }),
})
const wallets = computed<StoreScope>({
  get: () => user.value.scope,
  set: (next) => (user.value = { ...user.value, scope: next }),
})
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))

const search = ref(user.value.text ?? '')
watchDebounced(search, (value) => (user.value = { ...user.value, text: value.trim() || null }), { debounce: 300 })
</script>

<template>
  <div class="grid min-w-0 gap-2 pb-3" data-feed-filters>
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <span
        v-for="chip in lockedChips"
        :key="chip.key"
        class="inline-flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-medium text-muted-foreground"
        :title="t('operationsFeed.locked')"
        data-feed-locked
      >
        <Lock class="size-4 shrink-0" aria-hidden="true" />
        <span class="min-w-0 truncate">{{ chip.label }}</span>
        <span class="sr-only">{{ t('operationsFeed.locked') }}</span>
      </span>
      <PeriodPicker v-if="has('period')" v-model="period" :default-range="allTime" look="chip" size="sm" />
      <FilterCategory v-if="has('category')" v-model="category" chip />
      <StoreNodeSelect
        v-if="has('account')"
        v-model:scope="wallets"
        multiple
        :nodes="nodes"
        variant="chip"
        :empty-label="t('filter.allStores')"
        :placeholder="t('filter.stores')"
      />
    </div>
    <div v-if="has('search')" class="relative min-w-0">
      <Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        :id="`${props.idPrefix}-search`"
        v-model="search"
        type="search"
        class="rounded-full pr-3 pl-9"
        :placeholder="t('filter.search')"
        :aria-label="t('filter.search')"
        data-feed-search
      />
    </div>
  </div>
</template>
