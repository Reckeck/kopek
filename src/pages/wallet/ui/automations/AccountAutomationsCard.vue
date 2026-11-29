<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { AutomationDetailsSheet } from '@/widgets/automation-details'
import { AccountAutomations } from '@/widgets/automation-list'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'

/**
 * The account's «Автоматизации» (owner Q103, 29.11) with the card of one of them over the page: a row sets `?card=<id>`,
 * closing drops it, so «Назад» closes the card first.
 */
const props = defineProps<{ accountId: string }>()
const route = useRoute()
const router = useRouter()
const cardId = computed(() => (typeof route.query.card === 'string' ? route.query.card : null))
const cardOpen = computed({
  get: () => cardId.value !== null,
  set: (open: boolean) => {
    if (!open && cardId.value) void router.replace({ query: { ...route.query, card: undefined } })
  },
})
const cardShown = useHeldWhileClosed(cardOpen, cardId)
</script>

<template>
  <AccountAutomations :account-id="props.accountId" />
  <AutomationDetailsSheet v-model:open="cardOpen" :automation-id="cardShown" />
</template>
