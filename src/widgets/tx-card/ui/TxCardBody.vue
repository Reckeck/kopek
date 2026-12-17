<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { AttachmentsList } from '@/features/attachment-edit'
import { TxMeterBlock } from '@/features/utility-month'
import { exchangeLegs, txLegFlow, useTxTitle } from '@/entities/transaction'
import { txIsMove, txKind, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'
import { Button } from '@/shared/ui/button'
import { EntityLink } from '@/shared/ui/entity-link'
import { StoreDot } from '@/shared/ui/store-dot'

import { txFacts } from '../lib/tx-facts'
import { txWhen } from '../lib/tx-when'
import TxCardActions from './TxCardActions.vue'
import TxCardCashback from './TxCardCashback.vue'
import TxCardChain from './TxCardChain.vue'
import TxCardOrigin from './TxCardOrigin.vue'
import TxCardParts from './TxCardParts.vue'
import TxCardPeriod from './TxCardPeriod.vue'
import TxCardSplit from './TxCardSplit.vue'
import TxCardRate from './TxCardRate.vue'
import TxCardCost from './TxCardCost.vue'
import TxCardItems from './TxCardItems.vue'
import TxCardTaxes from './TxCardTaxes.vue'
import TxCardWithheld from './TxCardWithheld.vue'

/**
 * The card's content (boards 438825, 438138): the signed amount as the row shows it, what and when,
 * the rows that have a value, the similar operations, its chain (Q79) and the three actions.
 */
const props = defineProps<{ tx: Transaction; similarTo: RouteLocationRaw | null; similarCount: number | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const router = useRouter()
const context = useTxContext()
const titleOf = useTxTitle()
/** A payment entered by its price: its cost block says the receipt and the cashback (card-fx D6). */
const receipt = computed(() => ('payment' in props.tx ? (props.tx.payment.meta.receipt ?? null) : null))
const priced = computed(() => receipt.value !== null)

const ownMove = computed(() => txIsMove(props.tx))
const kind = computed(() => (ownMove.value ? 'transfer' : txKind(props.tx)))
/** The row's right column: a move's one sum, an exchange's received one, else the principal leg. */
const leg = computed(() => {
  const legs = txPrincipalLegs(props.tx)
  if (ownMove.value) return legs.find((item) => Number(item.amount) > 0) ?? legs[0]
  return exchangeLegs(legs).shown[0] ?? legs[0]
})
const decimals = computed(() => (leg.value && Number.isInteger(Number(leg.value.amount)) ? 0 : undefined))
const line = computed(() => {
  const when = txWhen(txMeta(props.tx).timestamp, { today: t('ui.today'), yesterday: t('ui.yesterday') })
  return [titleOf(props.tx).text, when].filter(Boolean).join(' · ')
})
const utilityItem = computed(() => ('payment' in props.tx ? (props.tx.payment.meta.utility_item_id ?? null) : null))
const facts = computed(() => txFacts(props.tx, context))

function openSimilar() {
  if (!props.similarTo) return
  void router.push(props.similarTo)
}
</script>

<template>
  <div class="grid content-start gap-4" data-tx-card-body>
    <div class="grid gap-0.5">
      <p class="text-hero min-w-0 truncate" data-tx-card-amount>
        <Money
          v-if="leg && receipt"
          :amount="leg.amount.startsWith('-') ? `-${receipt.amount}` : receipt.amount"
          :currency="receipt.currency"
          :at="txMeta(props.tx).timestamp"
          :flow="txLegFlow(kind, ownMove, leg.amount)"
          data-tx-card-price
        />
        <Money
          v-else-if="leg"
          :amount="leg.amount"
          :currency="leg.asset.symbol"
          :decimals="decimals"
          :at="txMeta(props.tx).timestamp"
          :flow="txLegFlow(kind, ownMove, leg.amount)"
        />
      </p>
      <p v-if="leg && receipt" class="truncate text-sm text-muted-foreground tabular-nums" data-tx-card-charged>
        {{ t(receipt.estimated ? 'cost.chargedApprox' : 'cost.chargedLower') }} <Money :amount="leg.amount.replace(/^-/, '')" :currency="leg.asset.symbol" />
      </p>
      <p class="truncate text-sm text-muted-foreground" data-tx-card-line>{{ line }}</p>
    </div>

    <dl v-if="facts.length" class="grid text-sm" data-tx-card-facts>
      <div v-for="(fact, index) in facts" :key="`${fact.key}-${index}`" class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
        <dt class="shrink-0 text-muted-foreground">{{ t(`opCard.fact.${fact.key}`) }}</dt>
        <dd v-if="fact.links" class="flex min-w-0 flex-wrap justify-end gap-x-1 text-right font-medium" data-tx-card-fact-links>
          <template v-for="(link, at) in fact.links" :key="`${link.target.kind}:${link.target.id}`">
            <span v-if="link.target.kind === 'store'" class="inline-flex min-w-0 items-center" data-tx-card-store>
              <StoreDot :store-id="link.target.id" /><EntityLink :target="link.target" :label="link.label" plain class="touch-hit" />
              <span v-if="link.part" class="ml-1 font-normal text-muted-foreground" data-tx-card-part>
                <Money :amount="link.part.amount" :currency="link.part.currency" />
              </span>
            </span>
            <EntityLink v-else :target="link.target" :label="link.label" plain class="touch-hit" /><span v-if="at < fact.links.length - 1 && !link.part" aria-hidden="true">,</span>
          </template>
        </dd>
        <dd v-else class="min-w-0 break-words text-right font-medium">{{ fact.value }}</dd>
      </div>
    </dl>

    <TxCardItems :tx="props.tx" />
    <TxCardCost v-if="priced" :tx="props.tx" @close="emit('close')" />
    <TxCardTaxes :tx="props.tx" />
    <TxCardWithheld :tx="props.tx" />
    <TxCardCashback v-if="!priced" :tx="props.tx" />
    <TxCardPeriod :tx="props.tx" />
    <TxMeterBlock v-if="utilityItem" :tx-id="txMeta(props.tx).id" :currency="leg?.asset.symbol ?? ''" />
    <TxCardOrigin :tx="props.tx" />
    <TxCardRate :tx="props.tx" />
    <TxCardParts :tx="props.tx" />
    <TxCardSplit :tx="props.tx" />
    <AttachmentsList :owner="{ kind: 'tx', id: txMeta(props.tx).id }" />

    <Button
      v-if="props.similarTo"
      variant="ghost"
      size="block"
      class="-mx-2 h-auto min-h-5 justify-between gap-3 px-2 py-0 font-medium"
      data-tx-card-similar
      @click="openSimilar"
    >
      <span class="truncate">
        {{ t('tx.menu.similar') }}<span v-if="props.similarCount !== null" class="tabular-nums"> · {{ props.similarCount }}</span>
      </span>
      <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
    </Button>

    <TxCardChain :tx="props.tx" />

    <TxCardActions :tx="props.tx" @close="emit('close')" />
  </div>
</template>
