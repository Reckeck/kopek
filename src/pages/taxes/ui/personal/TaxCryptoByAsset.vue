<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import TaxCardHead from '../TaxCardHead.vue'

/** The year's crypto result per asset (receipt-tax-cashback M5): the rows summed by asset. */
defineProps<{ assets: CryptoAssetGain[]; currency: string }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-crypto-by-asset>
    <TaxCardHead :title="t('taxPersonal.byAsset')" />
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="asset in assets" :key="asset.asset" class="flex items-center justify-between gap-3 py-3 text-sm" :data-tax-crypto-asset="asset.asset">
        <span class="text-muted-foreground">{{ asset.asset.toUpperCase() }} · {{ t('taxPersonal.trades', { count: asset.trades }) }}</span>
        <Money :amount="asset.gain" :currency="currency" :decimals="0" :convert="false" signed colored class="font-medium" />
      </div>
    </div>
  </Card>
</template>
