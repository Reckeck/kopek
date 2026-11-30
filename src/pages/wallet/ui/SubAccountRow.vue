<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreBadge } from '@/entities/store'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { boundCurrency } from '@/shared/lib/store-binding'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'

/**
 * One sub-account of «Субсчета»: its icon, name, kind and sum, opening its own page. An archived one (Q132) reads like
 * an archived category: muted, «в архиве» after its kind.
 */
const props = defineProps<{ store: Store; amount: number; currency: string; decimals: number }>()
const { t } = useI18n()

const target = computed(() => ({ name: 'wallet', params: { id: props.store.id } }))
const subtitle = computed(() => {
  const kind = props.store.sub_type ? t(`subType.${props.store.sub_type}`) : t(`stores.kind.${props.store.kind}`)
  const code = boundCurrency(props.store)
  return [kind, code, props.store.archived ? t('subAccount.archivedBadge') : ''].filter(Boolean).join(' · ')
})
</script>

<template>
  <!-- A right click (a long press on touch): the sub-account's actions, as on its card. -->
  <EntityMenu :target="{ kind: 'store', id: props.store.id }" :title="props.store.name">
    <RouterLink
      :to="target"
      :data-entity="pageEntityKey(target)"
      :data-sub-archived="props.store.archived || undefined"
      class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
        pointer-fine:hover:bg-muted/50"
    >
      <ListRow class="min-w-0 flex-1" :class="props.store.archived && 'opacity-70'" size="large" :title="props.store.name" :subtitle="subtitle">
        <template #leading><StoreBadge :store="props.store" data-list-row-icon /></template>
        <template #value><Money :amount="props.amount" :currency="props.currency" :decimals="props.decimals" /></template>
      </ListRow>
      <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
    </RouterLink>
  </EntityMenu>
</template>
