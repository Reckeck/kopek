<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { switchOn, withSwitch } from '../../lib/filter-switches'
import { FILTER_SWITCHES } from '../../transaction-filter.constants'
import { FilterAmount, FilterCategory, FilterContact, FilterKinds } from '../filter-pickers'
import { FilterSwitch } from '../filter-row'
import FilterForPeriod from './FilterForPeriod.vue'
import FilterPeriod from './FilterPeriod.vue'

/**
 * What the filter dialog edits (board 06 «Фильтр»): the period chips and «За период», then lines with a divider —
 * wallets, kinds, categories, people, amount (each opens its picker), then the on/off lines. The
 * board's lines come first; the flags it has no line for, and the page's `links`, follow in the same look.
 */
const props = defineProps<{ idPrefix: string }>()
defineSlots<{ links?(): unknown }>()
const draft = defineModel<TxFilter>({ required: true })
const { t } = useI18n()

/** «Покупки по карте» only where card purchases can be: with the crypto module, or when the filter already holds it. */
const crypto = useCryptoModule()
const switches = computed(() =>
  FILTER_SWITCHES.filter((item) => item.field !== 'card_purchases' || crypto.on.value || draft.value.card_purchases),
)

const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))

function field<Key extends keyof TxFilter>(key: Key) {
  return computed<TxFilter[Key]>({
    get: () => draft.value[key],
    set: (value) => {
      draft.value = { ...draft.value, [key]: value }
    },
  })
}
/** Several wallets with tick boxes (board 1084356). */
const scope = field('scope')
const kinds = field('kinds')
const category = field('category')
const contact = field('contact_id')
const amountMin = field('amount_min')
const amountMax = field('amount_max')
</script>

<template>
  <div class="grid" data-filter-panel>
    <FilterPeriod v-model="draft" />
    <FilterForPeriod v-model="draft" />
    <div class="grid divide-y divide-border">
      <StoreNodeSelect
        v-model:scope="scope"
        multiple
        :nodes="nodes"
        variant="row"
        :placeholder="t('filter.stores')"
        :empty-label="t('filter.allStoresChildren')"
        data-filter-stores
      />
      <FilterKinds v-model="kinds" />
      <FilterCategory v-model="category" />
      <FilterContact v-model="contact" />
      <FilterAmount v-model:min="amountMin" v-model:max="amountMax" :id-prefix="props.idPrefix" />
      <FilterSwitch
        v-for="item in switches"
        :id="`${props.idPrefix}-${item.field}`"
        :key="item.field"
        :label="t(item.label)"
        :model-value="switchOn(draft, item.field)"
        @update:model-value="draft = withSwitch(draft, item.field, $event)"
      />
      <slot name="links" />
    </div>
  </div>
</template>
