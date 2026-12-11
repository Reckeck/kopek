<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { decimalAbs } from '@/shared/lib/decimal'
import { Card } from '@/shared/ui/card'

import { headlineOf, isGain } from '../lib/conversion-figures'

/**
 * The answer in one line: what the conversion took in the period after cashback («Потеряно на конвертации 320 THB после
 * кэшбэка»), a gain when the cards beat the market. With one price currency it is in that currency; with several only the
 * base total exists, and a line under it says so. Nothing measured yet: the line says the loss cannot be worked out.
 */
const props = defineProps<{ report: ConversionReport }>()
const { t } = useI18n()
const figures = computed(() => headlineOf(props.report))
const several = computed(() => props.report.currencies.length > 1)
</script>

<template>
  <Card size="sm" data-conversion-total data-tour="conversion-total">
    <div class="grid gap-1">
      <p v-if="figures" class="text-lg font-semibold" :class="isGain(figures.net) ? 'text-success' : ''" data-conversion-headline>
        <i18n-t :keypath="isGain(figures.net) ? 'conversion.headline.gain' : 'conversion.headline.loss'" tag="span">
          <template #amount><Money :amount="decimalAbs(figures.net)" :currency="figures.currency" :convert="false" /></template>
        </i18n-t>
      </p>
      <p v-else class="text-lg font-semibold" data-conversion-headline-none>{{ t('conversion.headline.none') }}</p>
      <p v-if="figures" class="text-xs text-muted-foreground tabular-nums" data-conversion-headline-detail>
        <i18n-t keypath="conversion.headline.detail" tag="span">
          <template #loss><Money :amount="figures.loss" :currency="figures.currency" :convert="false" /></template>
          <template #cashback><Money :amount="figures.cashback" :currency="figures.currency" :convert="false" /></template>
        </i18n-t>
      </p>
      <p v-if="figures && several" class="text-xs text-muted-foreground" data-conversion-base>
        {{ t('conversion.headline.base', { currency: figures.currency.toUpperCase() }) }}
      </p>
    </div>
  </Card>
</template>
