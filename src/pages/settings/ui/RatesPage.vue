<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useRates } from '../model/use-rates'
import RateGroupCard from './parts/RateGroupCard.vue'

/**
 * «Курсы» (owner, 27.11, Q20; the rows follow board 383543 «Валюты»): the followed currencies, then the coins while
 * the crypto module shows, each with its rate and day change; «Обновлено …» under them. The list is the app's one
 * favourites list: the ★ in pickers and the conversions under an amount read it.
 */
const { t } = useI18n()
const rates = useRates()
</script>

<template>
  <div class="grid max-w-wide gap-4" data-settings-rates data-tour="settings-rates">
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
