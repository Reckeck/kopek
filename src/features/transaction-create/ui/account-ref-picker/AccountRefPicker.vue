<script setup lang="ts">
import { computed, inject } from 'vue'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'

import { QUICK_KEPT_WALLETS, quickWalletNodes } from '../../lib/quick-wallets'

/**
 * The wallet of a quick operation: the wallets an operation can be written on (a sub-account,
 * never a group that has live ones), chosen in the bottom sheet of `StoreNodeSelect`. An edited
 * operation's own wallets stay on offer (`QUICK_KEPT_WALLETS`).
 */
const props = defineProps<{
  invalid?: boolean
  placeholder?: string
  variant?: 'field' | 'plate' | 'inline' | 'row'
  caption?: string | ((balance: string) => string)
  /** A `row`'s name on the left («Счёт» of the edit form, board 466664). */
  rowLabel?: string
}>()
const model = defineModel<string>({ default: '' })
const tree = useStoreTree()
const kept = inject(QUICK_KEPT_WALLETS, null)
const nodes = computed(() => quickWalletNodes(tree.data.value, kept?.value))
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
  />
</template>
