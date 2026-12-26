<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import type { TxLegView } from '@/shared/lib/transactions'

import { legDecimals } from '@/shared/lib/leg-decimals'

import { txLegFlow } from '../../lib/tx-flow'

/**
 * The row's right column: each shown leg's signed sum, then the fee and the loss lines when there are any.
 * `given`: an exchange's other leg: the row reads `−60 000 ₽ → +640 USDT`, received on top and given under it on a phone, one line on desktop (T7).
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
  given?: TxLegView | null
  /** A payment entered by its price (card-fx D7): the price is the sum, the charge stands smaller under it. */
  receipt?: ReceiptAmount | null
}>()

const { t } = useI18n()
/** A whole sum reads without kopecks (`−3 420 ₽`); a sum with them keeps them. */
const priced = computed(() => (props.receipt && props.legs.length === 1 ? props.receipt : null))
const priceSigned = (leg: TxLegView) => (leg.amount.startsWith('-') ? `-${priced.value?.amount}` : priced.value?.amount)
const decimalsOf = legDecimals
</script>

<template>
  <!-- The amounts keep their width and sit at the right edge; the text column is the one that shrinks. -->
  <div class="ml-auto shrink-0 text-right">
    <template v-if="priced">
      <p class="whitespace-nowrap font-medium tabular-nums" data-tx-price>
        <Money
          :amount="priceSigned(props.legs[0])"
          :currency="priced.currency"
          :decimals="decimalsOf(priced.amount)"
          tiny
          :at="props.at"
          :flow="txLegFlow(props.kind, props.ownMove, props.legs[0].amount, props.inWallet)"
        />
      </p>
      <p class="whitespace-nowrap text-xs text-muted-foreground tabular-nums" data-tx-charged>
        <template v-if="priced.estimated">≈ </template><Money :amount="props.legs[0].amount.replace(/^-/, '')" :currency="props.legs[0].asset.symbol" />
      </p>
    </template>
    <p v-for="leg in priced ? [] : props.legs" :key="leg.store_id + leg.asset.symbol" class="whitespace-nowrap font-medium tabular-nums">
      <!-- Phone: the received side on top, the given one smaller under it; desktop: one line, given → received. -->
      <span v-if="props.given" class="flex flex-col items-end md:flex-row md:items-baseline md:gap-1" data-tx-sides>
        <span class="order-2 text-xs font-normal text-muted-foreground md:order-1 md:text-sm md:font-medium" data-tx-given>
          <Money :amount="props.given.amount" :currency="props.given.asset.symbol" :decimals="decimalsOf(props.given.amount)" :at="props.at" signed tiny />
        </span>
        <span class="hidden text-muted-foreground md:order-2 md:inline" aria-hidden="true">→</span>
        <span class="order-1 text-muted-foreground md:order-3" data-tx-got>
          <Money :amount="leg.amount" :currency="leg.asset.symbol" :decimals="decimalsOf(leg.amount)" :at="props.at" signed tiny />
        </span>
      </span>
      <Money v-else
        :amount="leg.amount"
        :currency="leg.asset.symbol"
        :decimals="decimalsOf(leg.amount)"
        tiny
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
