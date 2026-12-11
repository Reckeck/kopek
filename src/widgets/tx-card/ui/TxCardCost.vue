<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { PaymentCostBlock } from '@/entities/currency'
import { runTxEdit, txEditPlan } from '@/features/transaction-create'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'

import { usePaymentCost } from '../model/use-payment-cost'
import TxCardCashback from './TxCardCashback.vue'

/**
 * «Во сколько обошлось» of a payment entered by its price (card-fx D6): the shared figures (`PaymentCostBlock`) with what
 * belongs to an operation of the journal — «Поправить» for an estimated charge and the cashback with its own lines and
 * actions (`TxCardCashback`).
 */
const props = defineProps<{ tx: Transaction }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const query = usePaymentCost(() => props.tx)
const cost = computed(() => query.data.value ?? null)
const edit = computed(() => txEditPlan(props.tx))

function fix() {
  emit('close')
  runTxEdit(edit.value)
}
</script>

<template>
  <PaymentCostBlock
    v-if="cost"
    class="-mt-4"
    :cost="cost"
    :at="txMeta(props.tx).timestamp"
    data-tx-card-receipt
    data-tx-card-cost
    data-tour="tx-card-receipt"
  >
    <template #fix>
      <Button variant="outline" size="sm" :disabled="edit.type === 'blocked'" data-cost-fix @click="fix">{{ t('cost.fix') }}</Button>
    </template>
    <template #cashback>
      <TxCardCashback :tx="props.tx" compact :back="cost.back" :awaited="cost.awaited" :price-currency="cost.price_currency" />
    </template>
  </PaymentCostBlock>
</template>
