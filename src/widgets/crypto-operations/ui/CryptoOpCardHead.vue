<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'
import { formatDateTime } from '@/shared/lib/format'

import { legAmount, opTitle } from '../lib/op-view'
import { legFlowOf } from '../lib/leg-flow'
import { mainLeg, purchasePrice } from '../lib/purchase-view'

/**
 * What the operation is at a glance: the price of a purchase with the coins that left for it, else the coins that moved
 * (the received ones of a swap first), then its name and time.
 */
const props = defineProps<{ row: CryptoOpRow }>()
const { t } = useI18n()

const purchase = computed(() => props.row.purchase ?? null)
const price = computed(() => (purchase.value ? purchasePrice(purchase.value) : null))
const refund = computed(() => purchase.value?.state === 'refund')
const legs = computed(() => mainLeg(props.row.legs))
const flow = computed(() => legFlowOf(props.row))
/** The shop has its own line in the purchase under the head, so only the time stands here. */
const line = computed(() => [purchase.value?.shop ? '' : opTitle(props.row, t), formatDateTime(props.row.time)].filter(Boolean).join(' · '))
</script>

<template>
  <div class="grid gap-0.5" data-crypto-op-head>
    <p class="text-hero min-w-0 truncate" data-crypto-op-amount>
      <Money v-if="price" :amount="price" :currency="purchase?.price_currency" :at="props.row.time" :flow="refund ? 'income' : 'expense'" />
      <Money v-else-if="legs.main" :amount="legAmount(legs.main)" :currency="legs.main.symbol" :at="props.row.time" :flow="flow(legs.main)" :convert="false" />
    </p>
    <p v-if="price && props.row.legs.length" class="text-sm text-muted-foreground tabular-nums" data-crypto-op-coins>
      {{ t(refund ? 'cryptoPurchase.returnedLower' : 'cost.chargedLower') }}
      <template v-for="(leg, at) in props.row.legs" :key="`${leg.asset_key}-${leg.direction}`">
        <template v-if="at"> + </template><Money :amount="leg.amount" :currency="leg.symbol" :at="props.row.time" :convert="false" />
      </template>
    </p>
    <template v-else>
      <p v-for="leg in legs.rest" :key="`${leg.asset_key}-${leg.direction}`" class="text-sm text-muted-foreground tabular-nums" data-crypto-op-coins>
        <Money :amount="legAmount(leg)" :currency="leg.symbol" :at="props.row.time" signed :convert="false" />
      </p>
    </template>
    <p class="text-sm break-words text-muted-foreground" data-crypto-op-line>{{ line }}</p>
    <div v-if="props.row.flow_id || props.row.hidden" class="flex flex-wrap gap-2 pt-1.5">
      <Badge v-if="props.row.flow_id" variant="outline" data-crypto-op-exchange>{{ t('cryptoTrack.operations.exchange') }}</Badge>
      <Badge v-if="props.row.hidden" variant="neutral">{{ t('cryptoTrack.operations.hiddenBadge') }}</Badge>
    </div>
  </div>
</template>
