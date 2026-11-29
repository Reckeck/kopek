<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { pageEntityKey } from '@/shared/lib/entity-link'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'

import StoreBadge from '../store-badge/StoreBadge.vue'
import type { StoreRowLinkProps } from './store-row-link.types'

/** An account as a list row that opens its page: icon, name, its kind (and sub-accounts) under it, the sum at the end (the `#value` slot, a `<Money>`). */
defineOptions({ inheritAttrs: false })
const props = defineProps<StoreRowLinkProps>()
defineSlots<{ value?(): unknown }>()
const { t } = useI18n()

const target = computed(() => ({ name: 'wallet', params: { id: props.node.store.id } }))
const subtitle = computed(() => {
  const kind = t(`stores.kind.${props.node.store.kind}`)
  const count = props.node.children.length
  return count ? `${kind} · ${t('stores.subAccounts')}: ${count}` : kind
})
const tone = computed(() => (Number(props.node.subtree_base) < 0 ? 'negative' : 'ink'))
</script>

<template>
  <!-- A right click (a long press on touch): the account's actions, as on its card. -->
  <EntityMenu :target="{ kind: 'store', id: props.node.store.id }" :title="props.node.store.name" :description="subtitle">
  <RouterLink
    v-bind="$attrs"
    :to="target"
    :data-entity="pageEntityKey(target)"
    class="block outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-fine:hover:bg-muted/50"
    :class="props.size === 'large' ? 'px-4 focus-visible:ring-inset' : 'rounded-md px-1'"
    data-store-row
  >
    <ListRow :title="props.node.store.name" :subtitle="subtitle" :tone="tone" :size="props.size === 'large' ? 'large' : undefined">
      <template #leading><StoreBadge :store="props.node.store" data-list-row-icon /></template>
      <template #value><slot name="value" /></template>
    </ListRow>
  </RouterLink>
  </EntityMenu>
</template>
