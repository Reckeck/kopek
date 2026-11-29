<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { TransactionRow } from '@/entities/transaction'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { ContactDebt } from '../model/use-contact-debt'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «История с Олегом» (boards 858478, 848546): the last operations with the person, as the operation card draws them;
 * a row opens its card, «Все ›» the journal filtered to the person. The board's «с Олегом» declines the name, which the
 * app cannot do: the title is «История» with the name after it.
 */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
provideTxContext()

const query = computed(() => props.debt.history)
const items = computed(() => query.value.data.value?.items ?? [])
const all = computed(() => ({ name: 'transactions', query: txFilterToQuery(emptyTxFilter({ contact_id: props.debt.id.value })) }))
const title = computed(() => t('peopleScreen.history', { name: props.debt.contact.value?.name ?? '' }))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="contact-history" data-contact-history>
    <PeopleCardHeader :title="title" :link="t('peopleScreen.all')" :to="all" />
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!items.length"
      :empty-title="t('peopleScreen.noHistory')"
      skeleton="operations"
      :rows="3"
      compact
      @retry="query.refetch()"
    >
      <div class="divide-y divide-border">
        <TransactionRow v-for="tx in items" :key="txId(tx)" class="min-w-0 px-4" :tx="tx" density="compact" day-last openable @open="openTxDetails" />
      </div>
    </SectionState>
  </Card>
</template>
