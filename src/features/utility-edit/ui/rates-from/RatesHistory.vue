<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMonthKey } from '@/shared/lib/format'

/** The price history under the item (Q93): «Тариф с марта 2026: 6,5 ฿; до этого 6 ฿». */
const props = defineProps<{ item: UtilityItem }>()
const { t } = useI18n()
const rates = computed(() => props.item.rates ?? [])
const last = computed(() => rates.value.at(-1))
const before = computed(() => rates.value.at(-2))
const metered = computed(() => 'metered' in props.item.kind)
const priceShown = (rate: UtilityRate) => (metered.value ? rate.tariff : rate.amount) ?? '0'
</script>

<template>
  <p v-if="last && before && last.from" class="py-1.5 text-sm text-muted-foreground" data-rates-history>
    {{ t(metered ? 'utilityRates.tariffFrom' : 'utilityRates.amountFrom', { month: formatMonthKey(last.from) }) }}
    <span v-if="last.formula">{{ t('utilityRates.byFormula') }}</span>
    <Money v-else :amount="priceShown(last)" :currency="props.item.currency" />;
    {{ t('utilityRates.before') }}
    <span v-if="before.formula">{{ t('utilityRates.byFormula') }}</span>
    <Money v-else :amount="priceShown(before)" :currency="props.item.currency" />
  </p>
</template>
