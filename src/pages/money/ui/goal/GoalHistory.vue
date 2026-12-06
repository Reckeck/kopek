<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'

import type { GoalView } from '@/widgets/budget-sheets'

/**
 * «История» (boards 529264, 995356): the money that came into the goal's wallets since its start, as the operations
 * feed — two rows, then it grows in place; a row opens the operation's card beside the page. «⋯» leads to the
 * journal of the wallet from the start.
 */
const props = defineProps<{ view: GoalView }>()
const { t } = useI18n()
const loading = computed(() => props.view.operations.isPending.value && props.view.filter.value !== null)
const items = computed(() => props.view.deposits.value.map((move) => move.tx))
</script>

<template>
  <OperationsFeed
    :title="t('goalCard.history')"
    :locked="props.view.filter.value ?? {}"
    :items="items"
    :pending="loading"
    :rows="2"
    :store-id="props.view.store.value"
    day-last
    :journal="props.view.filter.value !== null"
    :empty-title="t('goalScreen.noHistory')"
    data-tour="goal-history"
    data-goal-history
  />
</template>
