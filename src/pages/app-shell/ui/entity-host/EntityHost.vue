<script setup lang="ts">
import { LimitEditor } from '@/features/budget-edit'
import { ChainAttachHost } from '@/features/chain-attach'
import { GoalDialog } from '@/features/goal-edit'
import { PriceAlertDialog } from '@/features/price-alert-edit'
import { EntitySheet } from '@/widgets/entity-sheet'
import { TxCardSheet } from '@/widgets/tx-card'

import EntityDeleteDialog from './EntityDeleteDialog.vue'
import { useEntityHost } from './use-entity-host'

/**
 * Every entity card of the app, drawn from the address (`?open=tx:t1`); a goal has its screen (`money-goal`). The chain
 * pickers the operation and chain cards open (Q79) live here too.
 */
const host = useEntityHost()
const { txCardOpen, cardOpen, goalOpen, budgetOpen, alertOpen } = host
</script>

<template>
  <TxCardSheet v-model:open="txCardOpen" :tx-id="host.top.value?.kind === 'tx' ? host.top.value.id : null" />
  <EntitySheet
    v-model:open="cardOpen"
    :card="host.current.value"
    :loading="host.card.isFetching.value"
    :error="host.card.error.value"
  />

  <GoalDialog v-model:open="goalOpen" :store-id="host.request.value?.target.id" />
  <LimitEditor v-model:open="budgetOpen" :category="host.request.value?.target.id" />
  <PriceAlertDialog v-model:open="alertOpen" :preset="host.request.value ? { symbol: host.request.value.title, price: '' } : null" />
  <EntityDeleteDialog />
  <ChainAttachHost />
</template>
