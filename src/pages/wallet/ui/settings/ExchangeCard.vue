<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { RefreshCw } from 'lucide-vue-next'

import { ExchangeKeyDialog, useExchangeActions, useExchangeConnection } from '@/features/exchange-key'
import { formatDateTime } from '@/shared/lib/format'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { Badge } from '@/shared/ui/badge'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Skeleton } from '@/shared/ui/skeleton'

import ExchangeImportNotes from './ExchangeImportNotes.vue'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Подключение Bybit» of an exchange wallet: the API key (read-only, kept on this device), the last import,
 * «Импортировать сейчас» and «Отключить». The key works from protection level 3 (spec E11): below it the card offers
 * the raise in Settings › «Модули» instead. Imported operations go straight into the crypto section (spec E7), so
 * nothing waits for an accept or reject here.
 */
const props = defineProps<{ storeId: string }>()
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const crypto = useCryptoModule()
const storeId = computed(() => props.storeId)
const connection = useExchangeConnection(storeId)
const { syncNow, disconnect } = useExchangeActions(storeId)
const keyOpen = ref(false)
const disconnectOpen = ref(false)

// «Новый счёт › Биржа» lands here on `connect=1`: the key dialog opens once, the address is left clean.
watch(
  [() => route.query.connect, () => crypto.reachable.value, () => connection.loading.value],
  ([connect, reachable, loading]) => {
    if (connect !== '1' || !reachable || loading) return
    if (!connection.connected.value) keyOpen.value = true
    const { connect: _dropped, ...rest } = route.query
    void router.replace({ query: rest })
  },
  { immediate: true },
)

const raise = () => void router.push({ name: 'settings', query: { section: 'modules', raise: '1' } })
const confirmDisconnect = () => disconnect.mutate(undefined, { onSuccess: () => (disconnectOpen.value = false) })

/** The last sync in a line: when and how many operations it recorded, or why it failed, or that none ran yet. */
const lastImport = computed(() => {
  const run = connection.lastRun.value
  if (!run) return t('bybitSync.never')
  const when = formatDateTime(run.at)
  return run.error ? t('bybitSync.lastFailed', { when }) : t('cryptoTrack.legacy.lastSync', { when, recorded: run.confirmed })
})
</script>

<template>
  <SettingsCard :title="t('exchangeKey.title')" data-tour="account-exchange" data-exchange-card>
    <template v-if="!crypto.known.value || connection.loading.value">
      <Skeleton class="my-3 h-5 w-full" />
    </template>
    <template v-else-if="!crypto.reachable.value">
      <SettingsRow :label="t('exchangeKey.keyRow')" :value="t('exchangeKey.raise')" data-exchange-raise @click="raise" />
      <p class="pt-1 pb-3 text-xs text-muted-foreground">{{ t('exchangeKey.locked') }}</p>
    </template>
    <template v-else-if="!connection.connected.value">
      <SettingsRow :label="t('exchangeKey.keyRow')" :value="t('exchangeKey.connect')" data-exchange-connect @click="keyOpen = true" />
      <p class="pt-1 pb-3 text-xs text-muted-foreground">{{ t('exchangeKey.hint') }}</p>
    </template>
    <template v-else>
      <SettingsRow :label="t('exchangeKey.keyRow')" :value="connection.hint.value" fixed data-exchange-key>
        <template v-if="connection.notVerified.value" #value>
          <span class="flex items-center gap-2">
            <Badge variant="warning" data-exchange-not-verified>{{ t('exchangeKey.notVerified') }}</Badge>
            {{ connection.hint.value }}
          </span>
        </template>
      </SettingsRow>
      <SettingsRow :label="t('exchangeKey.lastRow')" :value="lastImport" fixed data-exchange-last />
      <ExchangeImportNotes :run="connection.lastRun.value" />
      <SettingsRow
        :label="t('import.syncNow')"
        :disabled="syncNow.isPending.value"
        data-exchange-sync
        @click="syncNow.mutate()"
      >
        <template #value>
          <RefreshCw class="size-4 text-muted-foreground" :class="syncNow.isPending.value && 'animate-spin'" />
        </template>
      </SettingsRow>
      <SettingsRow :label="t('exchangeKey.disconnect')" tone="destructive" data-exchange-disconnect @click="disconnectOpen = true" />
    </template>
    <ExchangeKeyDialog v-model:open="keyOpen" :store-id="props.storeId" />
    <ConfirmDialog
      v-model:open="disconnectOpen"
      overlay="exchange-disconnect"
      :title="t('exchangeKey.disconnectTitle')"
      :description="t('exchangeKey.disconnectBody')"
      :confirm-label="t('exchangeKey.disconnect')"
      :pending="disconnect.isPending.value"
      @confirm="confirmDisconnect"
    />
  </SettingsCard>
</template>
