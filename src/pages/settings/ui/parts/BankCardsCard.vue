<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBankActions } from '@/features/bank-op-review'
import { quickWalletNodes } from '@/features/transaction-create'
import { maskLabel, useBankInbox } from '@/entities/bank-op'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'

import SettingsCard from './SettingsCard.vue'

/** Which account each card pays from: learnt with the first booked notification, changed or forgotten here. */
const { t } = useI18n()
const { cards, state } = useBankInbox()
const { setCard } = useBankActions()
const tree = useStoreTree()
const nodes = computed(() => quickWalletNodes(tree.data.value, cards.value.map((card) => card.store_id)))
const nameOf = (card: BankCard) => {
  const bank = state.data.value?.banks.find((entry) => entry.id === card.bank)?.name ?? card.bank
  return `${bank} ${card.mask ? maskLabel(card.mask) : t('bankPush.cards.noCard')}`
}
const change = (card: BankCard, storeId: string) =>
  setCard.mutate({ bank: card.bank, mask: card.mask, store_id: storeId || null })
</script>

<template>
  <SettingsCard v-if="cards.length > 0" :title="t('bankPush.cards.title')" data-tour="bank-push-cards">
    <StoreNodeSelect
      v-for="card in cards"
      :key="`${card.bank}:${card.mask}`"
      variant="row"
      :nodes="nodes"
      :row-label="nameOf(card)"
      :empty-label="t('bankPush.cards.forget')"
      :model-value="card.store_id"
      :data-bank-card="card.mask"
      @update:model-value="(storeId: string) => change(card, storeId)"
    />
  </SettingsCard>
</template>
