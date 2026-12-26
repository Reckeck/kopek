<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { Layers, Link2, TrendingUp } from 'lucide-vue-next'

import { useCryptoAccounts } from '@/entities/crypto-account'
import { positionResult, protocolsOf } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { useConnectedExchanges } from '@/features/exchange-key'
import { settingsQuery } from '@/shared/lib/settings-link'
import { Card } from '@/shared/ui/card'

import CardHead from '../capital/CardHead.vue'
import MoreRow from './MoreRow.vue'

/**
 * «Ещё» of «Крипто» (boards 441535, 1020684): the DeFi positions with their result, the trades of the exchanges and
 * the connected addresses and exchanges.
 */
const props = defineProps<{ positions: CryptoPositionView[]; exchanges: { id: string; name: string }[] }>()
const { t } = useI18n()
const route = useRoute()
const accounts = useCryptoAccounts()

const open = computed(() => props.positions.filter((position) => position.status === 'open'))
const result = computed(() => positionResult(open.value))
const protocols = computed(() => protocolsOf(open.value).length)
const connectedExchanges = useConnectedExchanges(computed(() => props.exchanges.map((exchange) => exchange.id)))
/** Followed addresses and exchanges connected by an API key, one count. */
const connected = computed(
  () => (accounts.data.value ?? []).filter((account) => !account.archived).length + connectedExchanges.value,
)
const settingsTo = computed(() => ({ query: settingsQuery(route.query, 'crypto', 'crypto-networks') }))
</script>

<template>
  <Card flush class="overflow-hidden" data-crypto-more>
    <CardHead :title="t('capitalScreen.crypto.moreTitle')" />
    <div class="divide-y divide-border">
      <MoreRow :title="t('cryptoTrack.positions.title')" :icon="Layers" :to="{ name: 'crypto-positions' }" data-crypto-more-defi>
        <template v-if="open.length" #subtitle>
          {{ t('capitalScreen.crypto.protocols', protocols) }} ·
          <Money :amount="result.value" currency="USD" :decimals="0" />
        </template>
        <template v-if="open.length" #value>
          <Money :amount="result.net" currency="USD" :decimals="0" signed colored />
        </template>
      </MoreRow>
      <MoreRow
        :title="t('capitalScreen.crypto.trades')"
        :subtitle="props.exchanges.map((exchange) => exchange.name).join(', ') || t('capitalScreen.crypto.tradesNone')"
        :icon="TrendingUp"
        :to="{ name: 'money-operations', query: { view: 'crypto' } }"
        data-crypto-more-trades
      />
      <MoreRow
        :title="t('capitalScreen.crypto.addresses')"
        :subtitle="connected ? t('capitalScreen.crypto.connected', connected) : t('capitalScreen.crypto.connectedNone')"
        :icon="Link2"
        :to="settingsTo"
        data-crypto-more-addresses
      />
    </div>
  </Card>
</template>
