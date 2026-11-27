<script setup lang="ts">
import { Card } from '@/shared/ui/card'

import type { CryptoAsset } from '../../lib/capital-shares'
import CryptoAssetRow from './CryptoAssetRow.vue'

/** A card of coins (boards 441535 «Активы», 441799 «Крипто · 618 000 ₽ · Подробнее ›»): the head from the owner, the rows. */
const props = defineProps<{ items: CryptoAsset[]; changes: Map<string, number>; currency?: string }>()
defineSlots<{ head(): unknown }>()
</script>

<template>
  <Card flush class="overflow-hidden" data-crypto-assets>
    <slot name="head" />
    <div class="divide-y divide-border">
      <CryptoAssetRow
        v-for="item in props.items"
        :key="item.key"
        :item="item"
        :change="props.changes.get(item.asset.symbol) ?? null"
        :currency="props.currency"
      />
    </div>
  </Card>
</template>
