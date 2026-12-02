<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ExchangeFields, ExchangeRateRow } from '@/features/currency-convert'
import type { QuickFormState } from '@/features/transaction-create'

import { QuickContactField } from '../quick-contact-field'

/**
 * What an exchange has under its two sides: «Курс» (Q81, the market one unless the user types their own), the deal
 * line against the market, and «Через кого» (Q80) — the exchanger, a P2P platform or a person the money went through,
 * one contact; «+ Новый контакт» starts it as an exchanger and the editor lets the kind be changed.
 */
/** `losses`: the line that says what the deal lost against the market (advanced). */
const props = defineProps<{ gave: string; got: string; from: string; to: string; places: number; losses?: boolean }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
</script>

<template>
  <ExchangeRateRow v-model:rate="form.rate" v-model:got="form.toAmount" :gave="props.gave" :from="props.from" :to="props.to" :at="form.timestamp" :places="props.places" />
  <ExchangeFields v-if="props.losses" :gave="props.gave" :got="props.got" :from="props.from" :to="props.to" :at="form.timestamp" />
  <div class="border-y border-border" data-exchange-via>
    <QuickContactField id="quick-via" v-model="form.contactId" kind="exchanger" :label="t('exchangeVia.label')" :placeholder="t('exchangeVia.nobody')" />
  </div>
</template>
