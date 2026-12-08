<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { CHAIN_LABELS } from '@/shared/lib/chains'
import { Button } from '@/shared/ui/button'

import { type KindFilter, type PositionFilter, filterChoices } from '../lib/positions-overview'

/**
 * The chips over the positions (owner, 27.11): Все / Пулы / Займы / Стейкинг, a network when there are several, and
 * «Показать закрытые» at the end when some are closed. A chip shows only when it has something to choose.
 */
const props = defineProps<{ positions: CryptoPositionView[]; hasClosed: boolean }>()
const filter = defineModel<PositionFilter>({ required: true })
const { t } = useI18n()

const choices = computed(() => filterChoices(props.positions))
const kinds = computed<KindFilter[]>(() => (choices.value.kinds.length ? ['all', ...choices.value.kinds] : []))
const CHIP = 'text-sm'
</script>

<template>
  <div v-if="kinds.length || choices.chains.length || props.hasClosed" class="flex flex-wrap gap-2" data-positions-filters>
    <Button
      v-for="kind in kinds"
      :key="kind"
      variant="chip"
      size="sm"
      :class="CHIP"
      :aria-pressed="filter.kind === kind"
      :data-positions-kind="kind"
      @click="filter = { ...filter, kind }"
    >
      {{ t(`cryptoTrack.overview.kind.${kind}`) }}
    </Button>
    <Button
      v-for="chain in choices.chains"
      :key="chain"
      variant="chip"
      size="sm"
      :class="CHIP"
      :aria-pressed="filter.chain === chain"
      :data-positions-chain="chain"
      @click="filter = { ...filter, chain: filter.chain === chain ? null : chain }"
    >
      {{ CHAIN_LABELS[chain] }}
    </Button>
    <Button
      v-if="props.hasClosed"
      variant="chip"
      size="sm"
      :class="CHIP"
      :aria-pressed="filter.closed"
      data-show-closed
      @click="filter = { ...filter, closed: !filter.closed }"
    >
      {{ t('cryptoTrack.positions.showClosed') }}<X v-if="filter.closed" />
    </Button>
  </div>
</template>
