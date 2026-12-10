<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import type { TxLegView } from '@/shared/lib/transactions'

import { txLegFlow } from '../../lib/tx-flow'

/**
 * The row's right column: each shown leg's signed sum, then the fee and the loss lines when there are any.
 * `given`: instead, what an exchange gave, unsigned, inside the line under the title (`· 45 000 ₽`, board 438602).
 */
const props = defineProps<{
  legs: TxLegView[]
  kind: TxKind
  ownMove: boolean
  /** The list is one wallet's history: the sums are seen from it. */
  inWallet: boolean
  at: string
  fee?: { amount: string; asset: string } | null
  loss?: TxLoss | null
  given?: boolean
  /** A payment entered by its price (card-fx D7): the price is the sum, the charge stands smaller under it. */
  receipt?: ReceiptAmount | null
}>()

const { t } = useI18n()
/** A whole sum reads without kopecks (`−3 420 ₽`); a sum with them keeps them. */
const priced = computed(() => (props.receipt && props.legs.length === 1 ? props.receipt : null))
const priceSigned = (leg: TxLegView) => (leg.amount.startsWith('-') ? `-${priced.value?.amount}` : priced.value?.amount)
const decimalsOf = (amount: string) => (Number.isInteger(Number(amount)) ? 0 : undefined)
</script>

<template>
  <span v-if="props.given" class="whitespace-nowrap tabular-nums" data-tx-given>
    <template v-for="leg in props.legs" :key="leg.store_id + leg.asset.symbol">
      {{ ' · ' }}<Money :amount="leg.amount.replace(/^-/, '')" :currency="leg.asset.symbol" :decimals="decimalsOf(leg.amount)" :at="props.at" />
    </template>
  </span>
  <!-- The amounts keep their width and sit at the right edge; the text column is the one that shrinks. -->
  <div v-else class="ml-auto shrink-0 text-right">
    <template v-if="priced">
      <p class="whitespace-nowrap font-medium tabular-nums" data-tx-price>
        <Money
          :amount="priceSigned(props.legs[0])"
          :currency="priced.currency"
          :decimals="decimalsOf(priced.amount)"
          :at="props.at"
          :flow="txLegFlow(props.kind, props.ownMove, props.legs[0].amount, props.inWallet)"
        />
      </p>
      <p class="whitespace-nowrap text-xs text-muted-foreground tabular-nums" data-tx-charged>
        <template v-if="priced.estimated">≈ </template><Money :amount="props.legs[0].amount.replace(/^-/, '')" :currency="props.legs[0].asset.symbol" />
      </p>
    </template>
    <p v-for="leg in priced ? [] : props.legs" :key="leg.store_id + leg.asset.symbol" class="whitespace-nowrap font-medium tabular-nums">
      <Money
        :amount="leg.amount"
        :currency="leg.asset.symbol"
        :decimals="decimalsOf(leg.amount)"
        :at="props.at"
        :flow="txLegFlow(props.kind, props.ownMove, leg.amount, props.inWallet)"
      />
    </p>
    <p v-if="props.fee" class="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
      {{ t('tx.fee') }} <Money :amount="props.fee.amount" :currency="props.fee.asset" />
    </p>
    <p v-if="props.loss && Number(props.loss.total) > 0" class="whitespace-nowrap text-xs text-warning tabular-nums" :title="t('losses.rowHint')">
      {{ t('losses.rowLabel') }} <Money :amount="props.loss.total" :currency="props.loss.currency" />
    </p>
  </div>
</template>
