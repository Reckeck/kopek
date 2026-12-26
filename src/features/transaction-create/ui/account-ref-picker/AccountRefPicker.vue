<script setup lang="ts">
import { type Component, computed, inject } from 'vue'

import { StoreNodeSelect, useTopupMarks } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'

import { admitsCurrency } from '../../lib/quick-currency'
import { QUICK_KEPT_WALLETS, balanceMarks, quickWalletNodes } from '../../lib/quick-wallets'

/**
 * The wallet of a quick operation: the wallets an operation can be written on (a sub-account,
 * never a group that has live ones), chosen in the bottom sheet of `StoreNodeSelect`. An edited
 * operation's own wallets stay on offer (`QUICK_KEPT_WALLETS`). A `#section` with its `walletsTitle` / `sectionTitle`
 * and `other` goes on to `StoreNodeSelect` (the people and companies of a transfer side, Q77). `topupOn` (the form's
 * date, blank — today) makes it a money-in picker: a deposit closed for top-ups by then is shown disabled (Q106).
 */
const props = defineProps<{
  invalid?: boolean
  placeholder?: string
  variant?: 'field' | 'plate' | 'inline' | 'row'
  caption?: string | ((balance: string) => string)
  /** A `row`'s name on the left («Счёт» of the edit form, board 466664). */
  rowLabel?: string
  title?: string
  searchLabel?: string
  walletsTitle?: string
  sectionTitle?: string
  other?: { name: string; icon: Component; note?: string } | null
  /** Money comes in on this date (a «Куда»): deposits closed for top-ups by then are disabled; unset for a source. */
  topupOn?: string | null
  /** Only the wallets that may receive this currency (a part of an exchange's «Получено», owner 30.11). */
  currency?: string
  /** An expense source: no crypto wallet and no property account (`quickWalletNodes`). */
  source?: boolean
  /** The amount is written in this currency: a wallet that holds it shows that balance. */
  balanceIn?: string
}>()
const model = defineModel<string>({ default: '' })
const tree = useStoreTree()
const kept = inject(QUICK_KEPT_WALLETS, null)
const nodes = computed(() =>
  quickWalletNodes(tree.data.value, kept?.value, { source: props.source }).filter(
    (node) => !props.currency || kept?.value.includes(node.store.id) || admitsCurrency(node.store, props.currency),
  ),
)
const topupMarks = useTopupMarks(nodes, () => props.topupOn)
const marks = computed(() => {
  const balances = balanceMarks(nodes.value, props.balanceIn ?? '')
  const ids = new Set([...Object.keys(balances), ...Object.keys(topupMarks.value ?? {})])
  if (!ids.size) return undefined
  return Object.fromEntries([...ids].map((id) => [id, { ...balances[id], ...topupMarks.value?.[id] }]))
})
</script>

<template>
  <StoreNodeSelect
    v-model="model"
    :nodes="nodes"
    :invalid="props.invalid"
    :placeholder="props.placeholder"
    :variant="props.variant"
    :caption="props.caption"
    :row-label="props.rowLabel"
    :aria-label="props.placeholder"
    :title="props.title"
    :search-label="props.searchLabel"
    :wallets-title="props.walletsTitle"
    :section-title="props.sectionTitle"
    :other="props.other"
    :marks="marks"
  >
    <template v-if="$slots.section" #section="scope"><slot name="section" v-bind="scope" /></template>
  </StoreNodeSelect>
</template>
