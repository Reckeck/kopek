<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { assetKey } from '@/shared/lib/asset-ref'
import { formatQuantity } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { EntityLink } from '@/shared/ui/entity-link'

import PositionCardHead from './PositionCardHead.vue'
import PositionField from './PositionField.vue'

/**
 * «Состав»: the coins a pool or a stake holds now and what each is worth. It stands where the pool board (383915) draws
 * «Диапазон цены», which the positions do not report yet; a coin without a price shows its amount and a dash. A coin's
 * name opens its asset screen: what the user holds of it in every account.
 */
const props = defineProps<{ position: CryptoPositionView }>()
const { t } = useI18n()
</script>

<template>
  <Card v-if="props.position.assets.length" flush class="overflow-hidden" data-position-parts>
    <PositionCardHead :title="t('positionScreen.parts.title')" />
    <div class="grid px-4 pb-3">
      <PositionField
        v-for="part in props.position.assets"
        :key="`${part.direction}:${part.asset_key}`"
        :label="`${formatQuantity(part.quantity, 4)} ${part.symbol}`"
        :data-position-part="part.symbol"
      >
        <template #label>
          {{ formatQuantity(part.quantity, 4) }}
          <EntityLink :target="{ kind: 'asset', id: assetKey(part.asset) }" :label="part.symbol" plain :menu="false" />
        </template>
        <Money v-if="part.value_usd" :amount="part.value_usd" currency="USD" :decimals="0" />
        <template v-else>—</template>
      </PositionField>
    </div>
  </Card>
</template>
