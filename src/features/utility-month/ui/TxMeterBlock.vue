<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { fromSumIssueText } from '@/shared/lib/from-sum-issue'
import { useTxMeter } from '../model/use-tx-meter'
import MonthMeterBlock from './MonthMeterBlock.vue'
import MonthMismatch from './MonthMismatch.vue'

/**
 * «Счётчик» in the card of a utility payment of a meter (spec M4, M6, M9): was → now, the used, how the reading came,
 * the formula in force, the warning when the paid sum is off it, and the operation's own formula and reading to edit.
 * It is the month sheet's block over the operation's data; nothing shows for a payment that is not of a meter.
 */
const props = defineProps<{ txId: string; currency: string }>()
const { t, locale } = useI18n()
const { meter, summary, mismatch, own, inForce } = useTxMeter(
  () => props.txId,
  () => props.currency,
  () => true,
)
const open = ref(true)
const block = ref<InstanceType<typeof MonthMeterBlock> | null>(null)
const issue = computed(() => (meter.value?.from_sum_issue ? fromSumIssueText(meter.value.from_sum_issue, t, locale.value) : ''))
</script>

<template>
  <section v-if="meter && !meter.multi_zone" class="grid gap-2" data-tx-card-meter>
    <MonthMismatch v-if="mismatch" :mismatch="mismatch" @fix="block?.focusFormula()" />
    <p v-if="issue" class="text-sm text-muted-foreground" data-month-sum-issue>{{ issue }}</p>
    <MonthMeterBlock
      ref="block"
      v-model:open="open"
      :item-id="meter.item_id"
      :period="meter.period"
      :unit="meter.unit"
      :tariff="String(meter.tariff)"
      paid
      :summary="summary"
      :in-force="inForce"
      :own="own"
      :title="t('txMeter.title')"
      :formula-label="t('txMeter.formula')"
    />
  </section>
</template>
