<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { ChevronRight, Layers, ListFilter } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { CHAIN_LABELS } from '@/shared/lib/chains'
import { formatPct } from '@/shared/lib/format'
import { ListRow } from '@/shared/ui/list-row'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { useCopyAmountAction } from '@/shared/ui/row-menu'

import { positionTitle } from '@/entities/crypto-position'
import type { PositionResultRowProps } from '../position-result.types'

/**
 * A position as «Вложено → сейчас» shows it (boards 441684, 1020853, the DeFi card of 441799): «Aave v3 · USDC»,
 * «76 000 → 81 600» under it, the result signed and coloured at the end and the rate or the network under that.
 * A figure nobody knows is a dash, never a zero; an approximate one carries «≈». The row opens the position (DeFi pool
 * 383915, DeFi lending 384058) and ends with a chevron; the owner gives it its side padding.
 */
const props = defineProps<PositionResultRowProps>()
const { t } = useI18n()

const target = computed(() => ({ name: 'capital-position', params: { id: props.position.id } }))
const router = useRouter()
const copyAmount = useCopyAmountAction()
/** A right click (a long press on touch): «Open», the operations of its protocol and network, its worth, then the card's (pin). */
const actions = () => [
  {
    id: 'operations',
    label: t('positionScreen.operations'),
    icon: ListFilter,
    run: () =>
      void router.push({
        name: 'transactions',
        query: { view: 'crypto', protocol: props.position.protocol, chain: props.position.chain, account: props.position.account_id },
      }),
  },
  { ...copyAmount(props.position.value_usd ?? 0, { currency: 'USD', decimals: 0 }), hidden: !known(props.position.value_usd) },
]
const known = (value: string | undefined | null): value is string => value !== undefined && value !== null
const note = computed(() => {
  const apr = props.position.apr
  if (known(apr) && props.position.kind !== 'pool') return t('cryptoTrack.result.apr', { rate: formatPct(Number(apr) * 100, { decimals: 1 }) })
  return CHAIN_LABELS[props.position.chain]
})
// RowMenu renders no element of its own: the row's class and data attributes go on the link.
defineOptions({ inheritAttrs: false })
</script>

<template>
  <EntityMenu :target="{ kind: 'defi_position', id: props.position.id }" :title="positionTitle(props.position)" :actions="actions()">
  <RouterLink
    v-bind="$attrs"
    :to="target"
    class="flex items-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
    data-position-row
    :data-position-id="props.position.id"
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="positionTitle(props.position)" :icon="Layers">
      <template #subtitle>
        <span class="tabular-nums" data-position-flow>
          <template v-if="known(props.position.invested_usd)"><Money :amount="props.position.invested_usd" currency="USD" :decimals="0" /></template>
          <template v-else>—</template>
          →
          <template v-if="known(props.position.value_usd)"><Money :amount="props.position.value_usd" currency="USD" :decimals="0" /></template>
          <template v-else>—</template>
        </span>
      </template>
      <template #value>
        <span class="grid justify-items-end">
          <span v-if="known(props.position.net_usd)" data-position-net>
            <template v-if="props.position.approximate">≈ </template>
            <Money :amount="props.position.net_usd" currency="USD" :decimals="0" signed colored />
          </span>
          <span v-else data-position-net-unknown>—</span>
          <span class="text-xs font-normal text-muted-foreground">{{ note }}</span>
        </span>
      </template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
  </EntityMenu>
</template>
