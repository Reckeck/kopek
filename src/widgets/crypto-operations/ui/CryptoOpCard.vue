<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCryptoOperation } from '@/entities/crypto-tx'
import { PaymentCostBlock } from '@/entities/currency'
import { parseError } from '@/shared/api/ipc'
import { DetailPanelScroll } from '@/shared/ui/detail-panel'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'

import CryptoOpCardActions from './CryptoOpCardActions.vue'
import CryptoOpCardDetails from './CryptoOpCardDetails.vue'
import CryptoOpCardHead from './CryptoOpCardHead.vue'
import CryptoOpCardPurchase from './CryptoOpCardPurchase.vue'

/**
 * One operation of the module whole: what moved and when, its purchase with what it cost in the end, what the user can
 * say about it, and everything the source reported. Nothing here edits an amount.
 */
const props = defineProps<{ opId: string }>()
const { t } = useI18n()
const query = useCryptoOperation(() => props.opId)
const detail = computed(() => query.data.value ?? null)
const missing = computed(() => parseError(query.error.value).code === 'NOT_FOUND')
const purchase = computed(() => detail.value?.purchase ?? null)
const refund = computed(() => purchase.value?.state === 'refund')
</script>

<template>
  <EmptyState v-if="missing" :title="t('entity.missing.title')" compact data-crypto-op-missing />
  <SectionState v-else :loading="query.isPending.value" :error="detail ? null : query.error.value" skeleton="list" :rows="5" compact @retry="query.refetch()">
    <div v-if="detail" class="flex min-h-0 min-w-0 flex-1 flex-col gap-4" data-tour="crypto-op-card" :data-crypto-op-card="detail.row.id">
      <CryptoOpCardHead class="shrink-0" :row="detail.row" />
      <DetailPanelScroll class="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
        <div v-if="purchase">
          <CryptoOpCardPurchase :row="detail.row" :purchase="purchase" />
          <PaymentCostBlock v-if="purchase.cost && !refund" :cost="purchase.cost" :at="detail.row.time" data-crypto-op-cost />
          <p v-if="refund" class="border-t border-border pt-3 text-xs text-muted-foreground" data-crypto-op-refund-note>{{ t('cryptoPurchase.refundNote') }}</p>
          <p v-if="purchase.counted !== 'yes'" class="border-t border-border pt-3 text-xs text-muted-foreground" data-crypto-op-not-counted>
            {{ t(`cryptoPurchase.notCounted.${purchase.counted}`) }}
          </p>
        </div>
        <CryptoOpCardActions :row="detail.row" />
        <CryptoOpCardDetails :row="detail.row" :titled="Boolean(purchase)" />
      </DetailPanelScroll>
    </div>
  </SectionState>
</template>
