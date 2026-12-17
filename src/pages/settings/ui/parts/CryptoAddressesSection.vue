<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Link2, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'

import { CryptoAddressCard, useCryptoAccounts, useCryptoSyncStatus } from '@/entities/crypto-account'
import { CryptoAddressDialog } from '@/features/crypto-address-connect'
import { useCryptoAddressActions } from '@/features/crypto-address-manage'
import { Button } from '@/shared/ui/button'
import { ActionMenu } from '@/shared/ui/action-menu'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Skeleton } from '@/shared/ui/skeleton'
import { EmptyState } from '@/shared/ui/empty-state'

/**
 * «Адреса» of the crypto module (Settings › «Источники данных»): the followed addresses with when each was last read,
 * «Обновить сейчас» and «Убрать адрес» in the «⋯» of a card (on a phone a sheet), and «Подключить адрес» that opens
 * the connect dialog. An address is read only: nothing is typed in but the public address itself.
 */
const { t } = useI18n()
const accounts = useCryptoAccounts()
const sync = useCryptoSyncStatus()
const { syncNow, forget } = useCryptoAddressActions()

const connectOpen = ref(false)
const route = useRoute()
const router = useRouter()
// «Новый счёт › Адрес в сети» lands here on `connect=address`: the connect dialog opens once.
watch(
  () => route.query.connect,
  (connect) => {
    if (connect !== 'address') return
    connectOpen.value = true
    const { connect: _dropped, ...rest } = route.query
    void router.replace({ query: rest })
  },
  { immediate: true },
)
const removing = ref<CryptoAccountView | null>(null)
const removeOpen = computed({
  get: () => removing.value !== null,
  set: (value) => {
    if (!value) removing.value = null
  },
})

const live = computed(() => (accounts.data.value ?? []).filter((account) => !account.archived))
const readAt = (id: string) => sync.data.value?.accounts?.find((entry) => entry.account_id === id)?.last_ok_at ?? null
const actionsOf = (account: CryptoAccountView) => [
  { id: 'sync', label: t('cryptoTrack.addresses.sync'), icon: RefreshCw, run: () => syncNow.mutate() },
  { id: 'remove', label: t('cryptoTrack.addresses.remove'), icon: Trash2, destructive: true, run: () => (removing.value = account) },
]

function confirmRemove() {
  const account = removing.value
  if (account) forget.mutate(account.id, { onSuccess: () => (removing.value = null) })
}
</script>

<template>
  <section class="grid gap-3" data-settings-crypto-addresses data-tour="crypto-addresses">
    <div class="flex flex-wrap items-center justify-between gap-3 px-1">
      <div class="grid gap-0.5">
        <h2 class="text-base font-medium">{{ t('cryptoTrack.addresses.title') }}</h2>
        <p class="text-sm text-muted-foreground">{{ t('cryptoTrack.addresses.lead') }}</p>
      </div>
      <Button v-if="live.length > 0" variant="outline" size="sm" data-crypto-connect @click="connectOpen = true">
        <Plus />{{ t('cryptoTrack.connect.title') }}
      </Button>
    </div>

    <Skeleton v-if="accounts.isPending.value" class="h-56" />
    <EmptyState
      v-if="!accounts.isPending.value && live.length === 0"
      :icon="Link2"
      :title="t('cryptoTrack.addresses.emptyTitle')"
      :description="t('cryptoTrack.addresses.emptyBody')"
    >
      <Button data-crypto-connect @click="connectOpen = true"><Plus />{{ t('cryptoTrack.connect.title') }}</Button>
    </EmptyState>

    <CryptoAddressCard
      v-for="account in live"
      :key="account.id"
      :name="account.name"
      :chain="account.chain"
      :address="account.address"
      :source="account.source"
      :read-at="readAt(account.id)"
      :data-address-account="account.id"
    >
      <ActionMenu :actions="actionsOf(account)" :label="t('cryptoTrack.addresses.menu', { name: account.name })" />
    </CryptoAddressCard>

    <CryptoAddressDialog v-model:open="connectOpen" />
    <ConfirmDialog
      v-model:open="removeOpen"
      overlay="crypto-address-remove"
      :title="t('cryptoTrack.addresses.removeTitle', { name: removing?.name ?? '' })"
      :description="t('cryptoTrack.addresses.removeBody')"
      :confirm-label="t('cryptoTrack.addresses.remove')"
      :pending="forget.isPending.value"
      @confirm="confirmRemove"
    />
  </section>
</template>
