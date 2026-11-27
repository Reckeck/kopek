<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { boundCurrency } from '@/shared/lib/store-binding'
import { storeIcon } from '@/shared/lib/store-icons'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { IconBadge } from '@/shared/ui/icon-badge'
import { ListRow } from '@/shared/ui/list-row'

import AccountCardHead from './AccountCardHead.vue'

/**
 * «Субсчета» (board 386151): «Основной» — what lies on the account itself — then each sub-account,
 * which opens its own page. «Новый ›» in the head (`add`, when the wallet may hold one more) opens «Новый субсчёт».
 * An icon takes its account's colour («Цвет и заметка»); a sub-account bound to a currency names it after its kind.
 */
const props = defineProps<{ overview: StoreOverview; canAdd?: boolean }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()
const tint = (store: Store) => (store.color ? { color: store.color } : undefined)

function kindOf(store: Store): string {
  const kind = store.sub_type ? t(`subType.${store.sub_type}`) : t(`stores.kind.${store.kind}`)
  const code = boundCurrency(store)
  return code ? `${kind} · ${code}` : kind
}
const target = (id: string) => ({ name: 'wallet', params: { id } })
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="sub-accounts">
    <AccountCardHead
      :title="t('accountScreen.sub.title')"
      :link="props.canAdd ? t('subAccount.new') : undefined"
      @link="emit('add')"
    />
    <div class="divide-y divide-border">
      <div class="flex items-center gap-3 px-4">
        <ListRow class="min-w-0 flex-1" size="large" :title="t('accountScreen.sub.own')">
          <template #leading><IconBadge :icon="storeIcon(props.overview.store)" size="md" :style="tint(props.overview.store)" data-list-row-icon /></template>
          <template #value><Money :amount="props.overview.own_base" :currency="props.overview.base_currency" :decimals="0" /></template>
        </ListRow>
      </div>
      <!-- A right click (a long press on touch): the sub-account's actions, as on its card. -->
      <EntityMenu v-for="child in props.overview.children" :key="child.store.id" :target="{ kind: 'store', id: child.store.id }" :title="child.store.name">
      <RouterLink
        :to="target(child.store.id)"
        :data-entity="pageEntityKey(target(child.store.id))"
        class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
          pointer-fine:hover:bg-muted/50"
      >
        <ListRow class="min-w-0 flex-1" size="large" :title="child.store.name" :subtitle="kindOf(child.store)">
          <template #leading><IconBadge :icon="storeIcon(child.store)" size="md" :style="tint(child.store)" data-list-row-icon /></template>
          <template #value><Money :amount="child.subtree_base" :currency="props.overview.base_currency" :decimals="0" /></template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
      </EntityMenu>
    </div>
  </Card>
</template>
