<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { ArrowLeftRight, Check, FileText, List, MoreHorizontal, Plus, Settings } from 'lucide-vue-next'

import { ReconcileDialog } from '@/features/transaction-create'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { storeTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'

import { walletLocation } from '../lib/wallet-views'

/**
 * The account's chips (board 386151, Chips): «Перевести» opens Quick add on a transfer from it,
 * «Сверить» the reconcile sheet (board 1025156), «Ещё» the rest — with «Новый субсчёт» (`addSub`) when the account
 * may hold one (`canAddSub`). The balance history (board 442549) has «Выписка» (`statement`) in place of «Ещё».
 */
const props = defineProps<{ storeId: string; name: string; currency: string; statement?: RouteLocationRaw; canAddSub?: boolean }>()
const emit = defineEmits<{ addSub: [] }>()
const reconciling = ref(false)
const { t } = useI18n()
const router = useRouter()

const more = computed<UiAction[]>(() => [
  {
    id: 'settings',
    icon: Settings,
    label: t('accountScreen.menu.settings'),
    opens: true,
    run: () => void router.push(walletLocation(props.storeId, 'settings')),
  },
  {
    id: 'operations',
    icon: List,
    label: t('accountScreen.menu.operations'),
    opens: true,
    run: () => void router.push({ name: 'transactions', query: txFilterToQuery(storeTxFilter(props.storeId)) }),
  },
  { id: 'sub-account', icon: Plus, label: t('subAccount.newLong'), hidden: !props.canAddSub, run: () => emit('addSub') },
])

const CHIP = 'h-9 gap-1.5 rounded-full px-3 [&_svg]:text-muted-foreground'
</script>

<template>
  <div class="flex flex-wrap gap-2" data-account-actions data-tour="account-actions">
    <Button variant="outline" :class="[CHIP, 'bg-card']" @click="openQuickAdd({ kind: 'transfer', storeId: props.storeId })">
      <ArrowLeftRight class="size-5" />
      {{ t('accountScreen.actions.transfer') }}
    </Button>
    <Button variant="outline" :class="[CHIP, 'bg-card']" @click="reconciling = true">
      <Check class="size-5" />
      {{ t('accountScreen.actions.reconcile') }}
    </Button>
    <Button
      v-if="props.statement"
      variant="outline"
      :class="[CHIP, 'bg-card']"
      data-account-statement
      @click="router.push(props.statement)"
    >
      <FileText class="size-5" />
      {{ t('accountScreen.actions.statement') }}
    </Button>
    <ActionMenu v-else :actions="more" :label="t('accountScreen.actions.more')" :sheet="{ title: props.name }">
      <template #trigger="{ open }">
        <Button variant="outline" @click="open" :class="[CHIP, 'border-dashed border-strong bg-transparent text-muted-foreground']">
          <MoreHorizontal class="size-5" />
          {{ t('accountScreen.actions.more') }}
        </Button>
      </template>
    </ActionMenu>
    <ReconcileDialog v-model:open="reconciling" :store-id="props.storeId" :currency="props.currency" />
  </div>
</template>
