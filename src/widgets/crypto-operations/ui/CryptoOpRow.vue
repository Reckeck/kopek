<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Hash } from 'lucide-vue-next'

import { useCryptoPurchaseActions } from '@/features/crypto-purchase-edit'
import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'
import { Interactive } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'
import { copyText } from '@/shared/lib/clipboard'
import { useCryptoOpOpen } from '@/shared/lib/crypto-op-card'
import { useIsPhone } from '@/shared/lib/phone'
import { useTxContext } from '@/shared/lib/tx-context'

import { legFlowOf } from '../lib/leg-flow'
import { cryptoOpIcon, legAmount, opPlace, opTitle, shortAddress } from '../lib/op-view'
import { purchasePrice } from '../lib/purchase-view'

/**
 * One operation of the module as a row of the shared list; a tap opens its card (`?op=`). A card purchase reads as one:
 * the shop, its category, city and wallet, the coins that left and the shop's price under them. Nothing here edits an
 * amount: they come from the network and are shown as they are.
 */
const props = defineProps<{ row: CryptoOpRow }>()
const { t } = useI18n()
const context = useTxContext()
const { openId, open } = useCryptoOpOpen()
const phone = useIsPhone()

const title = computed(() => opTitle(props.row, t))
const purchase = computed(() => props.row.purchase ?? null)
const price = computed(() => (purchase.value ? purchasePrice(purchase.value) : null))
/** A settled purchase says nothing; a held payment and a refund carry a word: beside the shop, on a phone first in the line. */
const state = computed(() =>
  purchase.value && purchase.value.state !== 'cleared' ? t(`cryptoPurchase.badge.${purchase.value.state}`) : '',
)
const lead = computed(() => (phone.value && state.value ? state.value.charAt(0).toUpperCase() + state.value.slice(1) : ''))
const openAction = useOpenAction()
const copyAmount = useCopyAmountAction()
const purchaseActions = useCryptoPurchaseActions()
/** A right click (a long press on touch): open the card, copy the sum, copy the hash or fill id, and the purchase as on the card. */
const actions = () => {
  const leg = props.row.legs[0]
  return [
    openAction(() => open(props.row.id)),
    { ...copyAmount(leg ? legAmount(leg) : 0, { currency: leg?.symbol }), hidden: !leg },
    {
      id: 'copy-reference',
      label: t(props.row.exchange ? 'cryptoTrack.operations.copyFill' : 'cryptoTrack.operations.copyHash'),
      icon: Hash,
      hidden: !props.row.reference,
      run: () => void copyText(props.row.reference ?? ''),
    },
    ...purchaseActions(props.row),
  ]
}
const incoming = computed(() => props.row.legs[0]?.direction === 'in')
/** The other side: the contact when one is known, else its address, with the direction's word. */
const other = computed(() => {
  const address = incoming.value ? props.row.from : props.row.to
  if (props.row.contact_name) return props.row.contact_name
  return address ? t(incoming.value ? 'cryptoTrack.operations.from' : 'cryptoTrack.operations.to', { address: shortAddress(address) }) : ''
})
const legFlow = computed(() => legFlowOf(props.row))
const category = computed(() => (purchase.value && props.row.categories.length ? context.categoriesName(props.row.categories) : ''))
const where = computed(() => (purchase.value ? [phone.value ? '' : purchase.value.city, opPlace(props.row)] : [other.value, opPlace(props.row)]).filter(Boolean).join(' · '))
const subtitle = computed(() => [lead.value, category.value, where.value].filter(Boolean).join(' · '))
</script>

<template>
  <RowMenu :actions="actions" :sheet="{ title, description: subtitle }">
    <Interactive
      as="button"
      type="button"
      kind="row"
      class="block w-full px-1 text-left"
      :class="openId === props.row.id && 'bg-hover'"
      :aria-current="openId === props.row.id || undefined"
      :data-crypto-op="props.row.id"
      :data-crypto-op-purchase-row="purchase ? purchase.state : undefined"
      data-crypto-op-open
      @click="open(props.row.id)"
    >
      <ListRow :title="title" :subtitle="subtitle" :icon="cryptoOpIcon(props.row)">
        <template v-if="state && !phone" #title>
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate">{{ title }}</span>
            <Badge variant="neutral" class="shrink-0 font-medium" data-crypto-op-badge>{{ state }}</Badge>
          </span>
        </template>
        <template v-if="category" #subtitle>
          <!-- A category the user gave is in ink; one the app guessed stays as quiet as the rest of the line. -->
          <template v-if="lead">{{ lead }} · </template>
          <span :class="!purchase?.categories_guessed && 'text-foreground'" :data-crypto-op-guess="purchase?.categories_guessed || undefined">{{ category }}</span>
          <template v-if="where"> · {{ where }}</template>
        </template>
        <template #value>
          <span v-for="leg in props.row.legs" :key="leg.asset_key + leg.direction" class="block">
            <Money :amount="legAmount(leg)" :currency="leg.symbol" :at="props.row.time" :flow="legFlow(leg)" :convert="false" />
          </span>
          <span v-if="price" class="block text-xs font-normal text-muted-foreground" data-crypto-op-price>
            <Money :amount="price.replace(/^-/, '')" :currency="purchase?.price_currency" :at="props.row.time" />
          </span>
          <span v-else-if="props.row.value_usd" class="block text-xs font-normal text-muted-foreground">
            <Money :amount="props.row.value_usd" currency="usd" signed />
          </span>
        </template>
      </ListRow>
    </Interactive>
  </RowMenu>
</template>
