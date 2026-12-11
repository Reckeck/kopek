<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'

import CryptoOpFact from './CryptoOpFact.vue'
import CryptoOpWallet from './CryptoOpWallet.vue'

/**
 * Everything the source reported about the operation: its kind, the two sides, the hash or the fill, the fee, the
 * protocol and the user's comment. Under a purchase it is the second half of the card and has a title (`titled`).
 */
const props = defineProps<{ row: CryptoOpRow; titled?: boolean }>()
const { t } = useI18n()

/** A purchase is told as one: the source knows it only as a transfer. */
const kind = computed(() =>
  props.row.purchase
    ? t(props.row.purchase.state === 'refund' ? 'cryptoPurchase.kind.refund' : 'cryptoPurchase.kind.purchase')
    : t(`cryptoTrack.operations.kind.${props.row.kind}`),
)
const incoming = computed(() => props.row.legs[0]?.direction === 'in')
/** The known contact stands by its name over the address of the other side. */
const senderName = computed(() => (incoming.value ? props.row.contact_name : undefined))
const recipientName = computed(() => (incoming.value ? undefined : props.row.contact_name))
</script>

<template>
  <section class="grid" data-crypto-op-details>
    <h3 v-if="props.titled" class="text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('cryptoPurchase.details') }}</h3>
    <dl class="grid text-sm">
      <CryptoOpFact :label="t('cryptoTrack.operations.filter.kind')">{{ kind }}</CryptoOpFact>
      <CryptoOpWallet v-if="!props.titled" :row="props.row" />
      <CryptoOpFact v-if="props.row.from || senderName" :label="t('cryptoTrack.operations.detail.sender')">
        {{ senderName || props.row.from }}<template v-if="senderName && props.row.from" #hint>{{ props.row.from }}</template>
      </CryptoOpFact>
      <CryptoOpFact v-if="props.row.to || recipientName" :label="t('cryptoTrack.operations.detail.recipient')">
        {{ recipientName || props.row.to }}<template v-if="recipientName && props.row.to" #hint>{{ props.row.to }}</template>
      </CryptoOpFact>
      <CryptoOpFact v-if="props.row.reference" :label="t(props.row.exchange ? 'cryptoTrack.operations.detail.fill' : 'cryptoTrack.operations.detail.hash')">
        <span data-crypto-op-reference>{{ props.row.reference }}</span>
      </CryptoOpFact>
      <CryptoOpFact v-if="props.row.gas && props.row.gas_symbol" :label="t('cryptoTrack.operations.detail.gas')">
        <Money :amount="props.row.gas.amount" :currency="props.row.gas_symbol" :convert="false" />
      </CryptoOpFact>
      <CryptoOpFact v-if="props.row.value_usd && !props.titled" :label="t('cryptoPurchase.fact.value')">
        <Money :amount="props.row.value_usd" currency="usd" signed />
      </CryptoOpFact>
      <CryptoOpFact v-if="props.row.protocol" :label="t('cryptoTrack.operations.detail.protocol')"><span class="capitalize">{{ props.row.protocol }}</span></CryptoOpFact>
      <CryptoOpFact v-if="props.row.comment" :label="t('cryptoTrack.operations.detail.description')">{{ props.row.comment }}</CryptoOpFact>
    </dl>
  </section>
</template>
