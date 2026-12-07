<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { propertyKindOf, rentedFigureLabel, StoreBadge } from '@/entities/store'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { assetCodes } from '@/shared/lib/store-binding'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'
import { interactiveVariants } from '@/shared/ui/interactive'

import { accountKindLine, accountSubtitle } from '../lib/account-subtitle'

/**
 * An account row of an opened class of «Капитал» (mockup List row): icon, name, what it is under it, the sum and a
 * chevron. A sub-account sits one step in per `depth` (Q37: the tree reads at a glance). The line under the name never
 * repeats the class (`accountKindLine`); `note` replaces it (the archive names the class the account was in).
 */
const props = withDefaults(defineProps<{ node: StoreTreeNode; currency?: string; depth?: number; note?: string; muted?: boolean }>(), {
  currency: undefined,
  depth: 0,
  note: undefined,
  muted: false,
})
const { t } = useI18n()

const target = computed(() => ({ name: 'wallet', params: { id: props.node.store.id } }))
const subtitle = computed(() => {
  // Archived sub-accounts stay out of «Капитал» (Q132), so they stay out of the count too.
  const count = props.node.children.filter((child) => !child.store.archived).length
  const store = props.node.store
  const kind =
    props.note ??
    accountKindLine(store, props.depth, {
      kind: store.liability ? t(`liabilityKind.${store.liability.kind}`) : t(`stores.kind.${store.kind}`),
      subType: store.sub_type ? t(`subType.${store.sub_type}`) : '',
      category: store.property ? t(`propertyCategory.${propertyKindOf(store.property.category)}`) : '',
    })
  // Cash is one wallet in any currency: its line names the currencies it holds («RUB · USD»), old pockets included.
  const currencies = props.node.store.kind === 'cash' ? assetCodes(props.node.top_assets) : []
  const children = currencies.length > 1 ? currencies.join(' · ') : count ? `${t('stores.subAccounts')}: ${count}` : null
  return accountSubtitle(props.node.store.name, kind, children) || undefined
})
/** 16 px of the card's side, then 52 px a level: the child's icon starts under its parent's name. */
const indent = computed(() => ({ paddingLeft: `${1 + props.depth * 3.25}rem` }))
/** Q100b: a rented home reads «Аренда», not «0 ₽». */
const rent = computed(() => rentedFigureLabel(props.node.store, t))
const tone = computed(() => (Number(props.node.subtree_base) < 0 && !props.muted ? 'negative' : 'ink'))
</script>

<template>
  <!-- A right click (a long press on touch): the account's actions, as on its card. -->
  <EntityMenu :target="{ kind: 'store', id: props.node.store.id }" :title="props.node.store.name" :description="subtitle">
  <RouterLink
    :to="target"
    :data-entity="pageEntityKey(target)"
    :style="indent"
    class="flex min-w-0 flex-1 items-center gap-3 pr-4" :class="interactiveVariants({ kind: 'row' })"
    data-store-row
    :data-depth="props.depth"
  >
    <ListRow class="min-w-0 flex-1" :title="props.node.store.name" :subtitle="subtitle" :tone="tone">
      <template #leading><StoreBadge :store="props.node.store" data-list-row-icon /></template>
      <template #value>
        <span v-if="rent" class="font-normal text-muted-foreground" data-store-row-rent>{{ rent }}</span>
        <span v-else :class="props.muted && 'font-normal text-muted-foreground'">
          <Money :amount="props.node.subtree_base" :currency="props.currency" :decimals="0" />
        </span>
      </template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
  </EntityMenu>
</template>
