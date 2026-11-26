<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { storeIcon } from '@/shared/lib/store-icons'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

import AccountCardHead from './AccountCardHead.vue'

/**
 * «Субсчета» (board 386151): «Основной» — what lies on the account itself — then each sub-account,
 * which opens its own page.
 */
const props = defineProps<{ overview: StoreOverview }>()
const { t } = useI18n()

const kindOf = (store: Store) => (store.sub_type ? t(`subType.${store.sub_type}`) : t(`stores.kind.${store.kind}`))
const target = (id: string) => ({ name: 'wallet', params: { id } })
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="sub-accounts">
    <AccountCardHead :title="t('accountScreen.sub.title')" />
    <div class="divide-y divide-border">
      <div class="flex items-center gap-3 px-4">
        <ListRow class="min-w-0 flex-1" size="large" :title="t('accountScreen.sub.own')" :icon="storeIcon(props.overview.store)">
          <template #value><Money :amount="props.overview.own_base" :currency="props.overview.base_currency" :decimals="0" /></template>
        </ListRow>
      </div>
      <RouterLink
        v-for="child in props.overview.children"
        :key="child.store.id"
        :to="target(child.store.id)"
        :data-entity="pageEntityKey(target(child.store.id))"
        class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
          pointer-fine:hover:bg-muted/50"
      >
        <ListRow class="min-w-0 flex-1" size="large" :title="child.store.name" :subtitle="kindOf(child.store)" :icon="storeIcon(child.store)">
          <template #value><Money :amount="child.subtree_base" :currency="props.overview.base_currency" :decimals="0" /></template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
    </div>
  </Card>
</template>
