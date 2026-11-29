<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useTxCard } from '../model/use-tx-card'
import TxCardBody from './TxCardBody.vue'
import TxCardSkeleton from './TxCardSkeleton.vue'

/** The operation at `id`: its card, its skeleton while it is read, a line when it is gone. */
const props = defineProps<{ txId: string | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const card = useTxCard(() => props.txId)
</script>

<template>
  <TxCardBody
    v-if="card.tx.value"
    :tx="card.tx.value"
    :similar-to="card.similarTo.value"
    :similar-count="card.similarCount.value"
    @close="emit('close')"
  />
  <TxCardSkeleton v-else-if="card.query.isPending.value || card.query.isFetching.value" />
  <p v-else class="text-sm text-muted-foreground" data-tx-card-missing>{{ t('entity.missing.title') }}</p>
</template>
