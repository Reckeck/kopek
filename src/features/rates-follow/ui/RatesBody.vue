<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useRates } from '../model/use-rates'
import RateGroupCard from './RateGroupCard.vue'

const { t } = useI18n()
const rates = useRates()
</script>

<template>
  <div class="grid gap-4" data-settings-rates>
    <p class="text-sm text-muted-foreground">{{ t('settingsRates.lead') }}</p>
    <template v-if="rates.ready.value">
      <RateGroupCard
        group="fiat"
        :title="t('settingsRates.fiat')"
        :rows="rates.fiat.value"
        :base="rates.base.value"
        :source="t('settingsRates.source.fiat')"
        @add="rates.add"
        @remove="rates.remove"
        @move="rates.move"
      />
      <RateGroupCard
        v-if="rates.cryptoOn.value"
        group="crypto"
        :title="t('settingsRates.crypto')"
        :rows="rates.crypto.value"
        :base="rates.base.value"
        :source="t('settingsRates.source.crypto')"
        @add="rates.add"
        @remove="rates.remove"
        @move="rates.move"
      />
      <p class="min-h-4 px-1 text-xs text-muted-foreground" data-rates-updated>{{ rates.updated.value }}</p>
    </template>
  </div>
</template>
