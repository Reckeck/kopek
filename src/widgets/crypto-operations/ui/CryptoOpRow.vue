<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Hash } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'
import { copyText } from '@/shared/lib/clipboard'
import { formatDateTime } from '@/shared/lib/format'
import { type MoneyFlow, flowOfAmount } from '@/shared/lib/money-flow'

import { cryptoOpIcon, legAmount, opPlace, opTitle, shortAddress } from '../lib/op-view'

/**
 * One operation of the module as a row of the shared list. A tap opens the chain under it: every leg
 * of the exchange or swap, the two sides, the reference and the fee. Nothing here edits an amount:
 * they come from the network and are shown as they are.
 */
const props = defineProps<{ row: CryptoOpRow }>()
const { t } = useI18n()

const title = computed(() => opTitle(props.row, t))
const expanded = ref(false)
const openAction = useOpenAction()
const copyAmount = useCopyAmountAction()
/** A right click (a long press on touch): open the chain under the row, copy its sum, copy its hash or fill id. */
const actions = () => {
  const leg = props.row.legs[0]
  return [
    { ...openAction(() => (expanded.value = !expanded.value)), label: t(expanded.value ? 'actions.close' : 'actions.open') },
    { ...copyAmount(leg ? legAmount(leg) : 0, { currency: leg?.symbol }), hidden: !leg },
    {
      id: 'copy-reference',
      label: t(props.row.exchange ? 'cryptoTrack.operations.copyFill' : 'cryptoTrack.operations.copyHash'),
      icon: Hash,
      hidden: !props.row.reference,
      run: () => void copyText(props.row.reference ?? ''),
    },
  ]
}
const incoming = computed(() => props.row.legs[0]?.direction === 'in')
/** The other side: the contact when one is known, else its address, with the direction's word. */
const other = computed(() => {
  const address = incoming.value ? props.row.from : props.row.to
  if (props.row.contact_name) return props.row.contact_name
  return address ? t(incoming.value ? 'cryptoTrack.operations.from' : 'cryptoTrack.operations.to', { address: shortAddress(address) }) : ''
})
/** D7: ink out, green in; the legs of an exchange or a swap are muted without a sign (as `txLegFlow`). */
const exchange = computed(() => Boolean(props.row.flow_id) || props.row.kind === 'swap')
const legFlow = (leg: CryptoOpLeg): MoneyFlow => (exchange.value ? 'move' : flowOfAmount(legAmount(leg)))
const subtitle = computed(() => [other.value, opPlace(props.row)].filter(Boolean).join(' · '))
const reference = computed(() =>
  props.row.reference ? t(props.row.exchange ? 'cryptoTrack.operations.fill' : 'cryptoTrack.operations.hash', { id: props.row.reference }) : '',
)
</script>

<template>
  <RowMenu :actions="actions" :sheet="{ title, description: subtitle }">
  <Collapsible v-slot="{ open }" v-model:open="expanded" :data-crypto-op="props.row.id">
    <CollapsibleTrigger class="flex w-full items-center gap-2 px-1 text-left" data-crypto-op-open>
      <ListRow class="min-w-0 flex-1" :title="title" :subtitle="subtitle" :icon="cryptoOpIcon(props.row)">
        <template #value>
          <span v-for="leg in props.row.legs" :key="leg.asset_key + leg.direction" class="block">
            <Money :amount="legAmount(leg)" :currency="leg.symbol" :at="props.row.time" :flow="legFlow(leg)" :convert="false" />
          </span>
          <span v-if="props.row.value_usd" class="block text-xs font-normal text-muted-foreground">
            <Money :amount="props.row.value_usd" currency="usd" signed />
          </span>
        </template>
      </ListRow>
      <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform" :class="open && 'rotate-180'" aria-hidden="true" />
      <span class="sr-only">{{ t('cryptoTrack.operations.open') }}</span>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <div class="grid gap-1 px-3 pb-3 text-xs text-muted-foreground" data-crypto-op-chain>
        <div class="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{{ t(`cryptoTrack.operations.kind.${props.row.kind}`) }}</Badge>
          <Badge v-if="props.row.flow_id" variant="outline" data-crypto-op-exchange>{{ t('cryptoTrack.operations.exchange') }}</Badge>
          <Badge v-if="props.row.hidden" variant="secondary">{{ t('cryptoTrack.operations.hiddenBadge') }}</Badge>
          <span>{{ formatDateTime(props.row.time) }}</span>
        </div>
        <p v-for="leg in props.row.legs" :key="`${leg.asset_key}-${leg.direction}`" class="tabular-nums">
          <Money :amount="legAmount(leg)" :currency="leg.symbol" :at="props.row.time" signed :convert="false" />
        </p>
        <p v-if="props.row.from || props.row.to" class="break-all">{{ shortAddress(props.row.from) }} → {{ shortAddress(props.row.to) }}</p>
        <p v-if="reference" class="break-all">{{ reference }}</p>
        <p v-if="props.row.protocol || props.row.comment">{{ [props.row.protocol, props.row.comment].filter(Boolean).join(' · ') }}</p>
        <p v-if="props.row.gas && props.row.gas_symbol" class="tabular-nums">
          {{ t('cryptoTrack.operations.gas') }} <Money :amount="props.row.gas.amount" :currency="props.row.gas_symbol" :convert="false" />
        </p>
      </div>
    </CollapsibleContent>
  </Collapsible>
  </RowMenu>
</template>
