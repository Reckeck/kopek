<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { assetCodes } from '@/shared/lib/store-binding'
import { storeIcon } from '@/shared/lib/store-icons'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'

import { accountSubtitle } from '../lib/account-subtitle'

/** An account row of the accounts list (mockup List row): icon, name, its kind under it, the sum and a chevron. */
const props = defineProps<{ node: StoreTreeNode; currency?: string }>()
const { t } = useI18n()

const target = computed(() => ({ name: 'wallet', params: { id: props.node.store.id } }))
const subtitle = computed(() => {
  const count = props.node.children.length
  const kind = t(`stores.kind.${props.node.store.kind}`)
  // Cash is one wallet in any currency: its line names the currencies it holds («RUB · USD»), old pockets included.
  const currencies = props.node.store.kind === 'cash' ? assetCodes(props.node.top_assets) : []
  const children = currencies.length > 1 ? currencies.join(' · ') : count ? `${t('stores.subAccounts')}: ${count}` : null
  return accountSubtitle(props.node.store.name, kind, children) || undefined
})
const tone = computed(() => (Number(props.node.subtree_base) < 0 ? 'negative' : 'ink'))
</script>

<template>
  <!-- A right click (a long press on touch): the account's actions, as on its card. -->
  <EntityMenu :target="{ kind: 'store', id: props.node.store.id }" :title="props.node.store.name" :description="subtitle">
  <RouterLink
    :to="target"
    :data-entity="pageEntityKey(target)"
    class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring
      focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
    data-store-row
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="props.node.store.name" :subtitle="subtitle" :icon="storeIcon(props.node.store)" :tone="tone">
      <template #value><Money :amount="props.node.subtree_base" :currency="props.currency" :decimals="0" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
  </EntityMenu>
</template>
