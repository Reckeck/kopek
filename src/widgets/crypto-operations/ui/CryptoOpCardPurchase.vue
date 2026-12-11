<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import { useTxContext } from '@/shared/lib/tx-context'
import { EntityLink } from '@/shared/ui/entity-link'

import { purchasePlace } from '../lib/purchase-view'
import CryptoOpFact from './CryptoOpFact.vue'
import CryptoOpWallet from './CryptoOpWallet.vue'

/**
 * What was bought: the shop, where, the category (with a note when the app guessed it), where the payment stands and the
 * card's points, which are a number and never money. Without a cost block the card's own charge is said here.
 */
const props = defineProps<{ row: CryptoOpRow; purchase: CryptoPurchaseDetail }>()
const { t, locale } = useI18n()
const context = useTxContext()

const place = computed(() => purchasePlace(props.purchase, locale.value))
const charged = computed(() => (props.purchase.cost || props.purchase.state === 'refund' ? undefined : props.purchase.charged))
const points = computed(() => (Number(props.purchase.points) > 0 ? formatQuantity(props.purchase.points) : ''))
</script>

<template>
  <dl class="grid text-sm" data-crypto-op-purchase>
    <CryptoOpFact v-if="props.purchase.shop" :label="t('cryptoPurchase.fact.shop')"><span data-crypto-op-shop>{{ props.purchase.shop }}</span></CryptoOpFact>
    <CryptoOpFact v-if="place" :label="t('cryptoPurchase.fact.place')"><span data-crypto-op-place>{{ place }}</span></CryptoOpFact>
    <CryptoOpFact :label="t('opCard.fact.category')">
      <span v-if="props.purchase.categories.length" class="flex flex-wrap justify-end gap-x-1" data-crypto-op-category>
        <template v-for="(key, at) in props.purchase.categories" :key="key">
          <EntityLink :target="{ kind: 'category', id: key }" :label="context.categoriesName([key])" plain class="touch-hit" />
          <span v-if="at < props.purchase.categories.length - 1" aria-hidden="true" class="-ml-1">,</span>
        </template>
      </span>
      <span v-else class="font-normal text-muted-foreground" data-crypto-op-category>{{ t('cryptoTrack.operations.meaning.categoryNone') }}</span>
      <template v-if="props.purchase.categories_guessed && props.purchase.categories.length" #hint>
        <span data-crypto-op-guessed>{{ t('cryptoPurchase.guessed') }}</span>
      </template>
    </CryptoOpFact>
    <CryptoOpWallet :row="props.row" />
    <CryptoOpFact :label="t('cryptoPurchase.fact.state')"><span data-crypto-op-state>{{ t(`cryptoPurchase.state.${props.purchase.state}`) }}</span></CryptoOpFact>
    <CryptoOpFact v-if="charged" :label="t('cost.charged')">
      <Money :amount="charged" :currency="props.purchase.charged_currency" :at="props.row.time" />
      <template v-if="Number(props.purchase.fee) > 0" #hint>
        {{ t('cost.fee') }} <Money :amount="props.purchase.fee" :currency="props.purchase.charged_currency" :at="props.row.time" />
      </template>
    </CryptoOpFact>
    <CryptoOpFact v-if="points" :label="t('cryptoPurchase.fact.points')"><span class="tabular-nums" data-crypto-op-points>{{ points }}</span></CryptoOpFact>
  </dl>
</template>
