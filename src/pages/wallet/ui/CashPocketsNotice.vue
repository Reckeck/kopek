<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

import { useMergePockets } from '../model/use-cash-wallet'

/**
 * Cash is one wallet (owner, 26.12). An older vault that split cash into pockets shows them as sub-accounts and, here,
 * offers «Объединить в один кошелёк» — never by itself.
 */
const props = defineProps<{ overview: StoreOverview }>()
const { t } = useI18n()

const mergeOpen = ref(false)
const merge = useMergePockets()
const pockets = computed(() => props.overview.children.map((child) => child.store.id))

function confirmMerge() {
  merge.mutate({ walletId: props.overview.store.id, pocketIds: pockets.value }, { onSuccess: () => (mergeOpen.value = false) })
}
</script>

<template>
  <Card class="flex items-center justify-between gap-3" data-cash-pockets>
    <p class="min-w-0 text-sm text-muted-foreground">{{ t('cashWallet.split', { count: pockets.length }) }}</p>
    <Button type="button" variant="outline" class="shrink-0" @click="mergeOpen = true">{{ t('cashWallet.merge') }}</Button>
    <ConfirmDialog
      v-model:open="mergeOpen"
      overlay="cash-merge"
      :title="t('cashWallet.mergeTitle')"
      :description="t('cashWallet.mergeBody', { count: pockets.length })"
      :confirm-label="t('cashWallet.merge')"
      :pending="merge.isPending.value"
      @confirm="confirmMerge"
    />
  </Card>
</template>
