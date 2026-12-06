<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'
import { accountTxFilter } from '@/shared/lib/tx-filter'

/**
 * «Операции» of the account (board 386151, Card): the operations feed locked to the account (a property lists its
 * bills and linked rent too). Ten rows, then it grows in place; a row opens the operation card beside the page.
 */
const props = defineProps<{ storeId: string; property?: boolean }>()
const { t } = useI18n()
const scope = computed(() => accountTxFilter(props.storeId, props.property ?? false))
</script>

<template>
  <OperationsFeed
    :title="t('accountScreen.operations.title')"
    :locked="scope"
    :filters="['period', 'category', 'search']"
    :rows="10"
    :store-id="props.storeId"
    :empty-title="t('accountScreen.operations.empty')"
    data-account-card="operations"
  />
</template>
