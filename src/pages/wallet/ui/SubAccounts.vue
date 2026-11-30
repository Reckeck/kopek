<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { PowerOff } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { splitArchived, StoreBadge } from '@/entities/store'
import { isGroupOnly } from '@/shared/lib/store-group'
import { ActionMenu } from '@/shared/ui/action-menu'
import { ArchiveFold } from '@/shared/ui/archive-fold'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

import { accountReading, readingValue } from '../lib/account-reading'
import { useGroupOnly } from '../model/use-group-only'
import AccountCardHead from './AccountCardHead.vue'
import OwnBalanceHint from './OwnBalanceHint.vue'
import SubAccountRow from './SubAccountRow.vue'

/**
 * «Субсчета» (board 386151): «Основной» — what lies on the account itself — then each sub-account,
 * which opens its own page. «Новый ›» in the head (`add`, when the wallet may hold one more) opens «Новый субсчёт».
 * An icon takes its account's colour («Цвет и заметка»); a sub-account bound to a currency names it after its kind.
 * «⋯» of «Основной» switches the own balance off (Q61): the line goes and the card says «Только субсчета». An account in
 * one currency of its own reads its lines in it (Q72), at the core's own rate of that currency. Archived sub-accounts
 * (Q132) read muted with «в архиве», folded into «Архив · N» after the live ones, or shown at once when none is live.
 */
const props = defineProps<{ overview: StoreOverview; canAdd?: boolean }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()

const archiveOpen = ref(false)
const groupOnly = computed(() => isGroupOnly(props.overview.store))
const { set: setGroupOnly, blocked, moveOut } = useGroupOnly(toRef(() => props.overview))
const reading = computed(() => accountReading(props.overview))
const inReading = (base: string) => readingValue(Number(base), reading.value)
const ownActions = computed(() => [{ id: 'group-only', icon: PowerOff, label: t('groupOnly.turnOff'), run: () => setGroupOnly(true) }])
/** Kopecks when the sum is not whole, as the balance figure (`AccountBalance`, owner 29.11). */
const exact = (amount: string | number) => (Number.isInteger(Number(amount)) ? 0 : 2)
/** Each sub-account with its sum in the card's reading, live ones apart from archived (Q132). */
const parts = computed(() =>
  splitArchived(
    props.overview.children.map((child) => {
      const amount = inReading(child.subtree_base)
      return { store: child.store, amount, decimals: exact(amount) }
    }),
  ),
)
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
      <SubAccountRow
        v-for="child in parts.live"
        :key="child.store.id"
        :store="child.store"
        :amount="child.amount"
        :currency="reading.currency"
        :decimals="child.decimals"
      />
      <ArchiveFold
        v-if="parts.live.length && parts.archived.length"
        v-model:open="archiveOpen"
        data-sub-archive
        :label="t('subAccount.archiveFold', { count: parts.archived.length })"
      >
        <SubAccountRow
          v-for="child in parts.archived"
          :key="child.store.id"
          :store="child.store"
          :amount="child.amount"
          :currency="reading.currency"
          :decimals="child.decimals"
        />
      </ArchiveFold>
      <template v-else-if="parts.archived.length">
        <p class="px-4 py-3 text-sm text-muted-foreground" data-sub-all-archived>{{ t('subAccount.allArchived') }}</p>
        <SubAccountRow
          v-for="child in parts.archived"
          :key="child.store.id"
          :store="child.store"
          :amount="child.amount"
          :currency="reading.currency"
          :decimals="child.decimals"
        />
      </template>
    </div>
    <OwnBalanceHint v-model:open="blocked" @move="moveOut" />
  </Card>
</template>
