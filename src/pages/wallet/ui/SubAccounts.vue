<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, PowerOff } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreBadge } from '@/entities/store'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { isGroupOnly } from '@/shared/lib/store-group'
import { boundCurrency } from '@/shared/lib/store-binding'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'

import { accountReading, readingValue } from '../lib/account-reading'
import { useGroupOnly } from '../model/use-group-only'
import AccountCardHead from './AccountCardHead.vue'
import OwnBalanceHint from './OwnBalanceHint.vue'

/**
 * «Субсчета» (board 386151): «Основной» — what lies on the account itself — then each sub-account,
 * which opens its own page. «Новый ›» in the head (`add`, when the wallet may hold one more) opens «Новый субсчёт».
 * An icon takes its account's colour («Цвет и заметка»); a sub-account bound to a currency names it after its kind.
 * «⋯» of «Основной» switches the own balance off (Q61): the line goes and the card says «Только субсчета». An account in
 * one currency of its own reads its lines in it (Q72), at the core's own rate of that currency.
 */
const props = defineProps<{ overview: StoreOverview; canAdd?: boolean }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()

function kindOf(store: Store): string {
  const kind = store.sub_type ? t(`subType.${store.sub_type}`) : t(`stores.kind.${store.kind}`)
  const code = boundCurrency(store)
  return code ? `${kind} · ${code}` : kind
}
const target = (id: string) => ({ name: 'wallet', params: { id } })
const groupOnly = computed(() => isGroupOnly(props.overview.store))
const { set: setGroupOnly, blocked, moveOut } = useGroupOnly(toRef(() => props.overview))
const reading = computed(() => accountReading(props.overview))
const inReading = (base: string) => readingValue(Number(base), reading.value)
const ownActions = computed(() => [{ id: 'group-only', icon: PowerOff, label: t('groupOnly.turnOff'), run: () => setGroupOnly(true) }])
/** Kopecks when the sum is not whole, as the balance figure (`AccountBalance`, owner 29.11). */
const exact = (amount: string | number) => (Number.isInteger(Number(amount)) ? 0 : 2)
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="sub-accounts">
    <AccountCardHead
      :title="t('accountScreen.sub.title')"
      :link="props.canAdd ? t('subAccount.new') : undefined"
      @link="emit('add')"
    />
    <div class="divide-y divide-border">
      <p v-if="groupOnly" class="px-4 py-3 text-sm text-muted-foreground" data-sub-only>{{ t('groupOnly.only') }}</p>
      <div v-else class="flex items-center gap-1 pr-2 pl-4" data-sub-own data-tour="account-own-balance">
        <ListRow class="min-w-0 flex-1" size="large" :title="t('accountScreen.sub.own')">
          <template #leading><StoreBadge :store="props.overview.store" data-list-row-icon /></template>
          <template #value><Money :amount="inReading(props.overview.own_base)" :currency="reading.currency" :decimals="exact(inReading(props.overview.own_base))" /></template>
        </ListRow>
        <ActionMenu :actions="ownActions" :label="t('groupOnly.menu')" :sheet="{ title: t('accountScreen.sub.own') }" />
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
          <template #leading><StoreBadge :store="child.store" data-list-row-icon /></template>
          <template #value><Money :amount="inReading(child.subtree_base)" :currency="reading.currency" :decimals="exact(inReading(child.subtree_base))" /></template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
      </EntityMenu>
    </div>
    <OwnBalanceHint v-model:open="blocked" @move="moveOut" />
  </Card>
</template>
