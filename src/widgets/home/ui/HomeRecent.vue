<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { TransactionRow } from '@/entities/transaction'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

/** «Недавние операции» (board 459404): the last few operations, «Все» opens the journal. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
provideTxContext()

const query = computed(() => props.home.recent)
const items = computed(() => query.value.data.value?.items ?? [])
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="recent">
    <HomeCardHeader :title="t('homeScreen.recent.title')" :link="t('homeScreen.links.all')" :to="{ name: 'transactions' }" />
    <SectionState
      compact
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!items.length"
      :empty-title="t('homeScreen.recent.empty')"
      :rows="4"
      @retry="query.refetch()"
    >
      <div class="divide-y divide-border">
        <TransactionRow v-for="tx in items" :key="txId(tx)" class="min-w-0 px-4" :tx="tx" :dated="false" />
      </div>
    </SectionState>
  </Card>
</template>
