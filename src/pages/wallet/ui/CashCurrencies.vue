<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'

import { currencyName, Money } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { storeTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { ListRow } from '@/shared/ui/list-row'

import type { CashBreakdown } from '../lib/cash-currencies'
import { useMergePockets } from '../model/use-cash-wallet'
import AccountCardHead from './AccountCardHead.vue'

/**
 * «По валютам» of the cash wallet (owner, 27.11): cash is one wallet, every cash operation goes to it in any fiat, and
 * this card splits what it holds by currency — a row per currency with its sum, which opens the operations of that
 * currency. A currency spent to zero waits under «Архив», folded and quiet, and still opens its history. An older vault
 * that split cash into pockets shows them as the same rows and offers «Объединить в один кошелёк» — never by itself.
 */
const props = defineProps<{ overview: StoreOverview; breakdown: CashBreakdown }>()
const { t, locale } = useI18n()

const archiveOpen = ref(false)
const mergeOpen = ref(false)
const merge = useMergePockets()
const pockets = computed(() => props.overview.children.map((child) => child.store.id))

function title(code: string): string {
  const name = currencyName(code, locale.value)
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`
}
const history = (code: string) => ({
  name: 'transactions',
  query: txFilterToQuery({ ...storeTxFilter(props.overview.store.id), asset: code }),
})
function confirmMerge() {
  merge.mutate({ walletId: props.overview.store.id, pocketIds: pockets.value }, { onSuccess: () => (mergeOpen.value = false) })
}
const ROW = 'flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50'
const BADGE = 'grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium'
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="cash-currencies" data-tour="account-cash-currencies">
    <AccountCardHead :title="t('cashWallet.title')" />
    <div class="divide-y divide-border">
      <RouterLink v-for="row in props.breakdown.held" :key="row.code" :to="history(row.code)" :class="ROW" :data-cash-currency="row.code">
        <ListRow class="min-w-0 flex-1" size="large" :title="title(row.code)" :subtitle="row.code">
          <template #leading><span :class="BADGE" aria-hidden="true">{{ currencySymbol(row.code) }}</span></template>
          <template #value><Money :amount="row.quantity" :currency="row.code" /></template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
      <template v-if="props.breakdown.archived.length">
        <Button
          type="button"
          variant="ghost"
          class="h-12 w-full justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent"
          :aria-expanded="archiveOpen"
          data-cash-archive
          @click="archiveOpen = !archiveOpen"
        >
          {{ t('cashWallet.archive', { count: props.breakdown.archived.length }) }}
          <ChevronDown class="size-4.5 shrink-0 transition-transform" :class="archiveOpen && 'rotate-180'" />
        </Button>
        <template v-if="archiveOpen">
          <RouterLink
            v-for="code in props.breakdown.archived"
            :key="code"
            :to="history(code)"
            :class="[ROW, 'text-muted-foreground']"
            :data-cash-currency="code"
          >
            <ListRow class="min-w-0 flex-1 opacity-70" :title="title(code)" :subtitle="code">
              <template #leading><span :class="[BADGE, 'size-8 text-xs']" aria-hidden="true">{{ currencySymbol(code) }}</span></template>
              <template #value><Money :amount="0" :currency="code" /></template>
            </ListRow>
            <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
          </RouterLink>
        </template>
      </template>
      <div v-if="pockets.length" class="grid gap-2 px-4 py-3" data-cash-pockets>
        <p class="text-sm text-muted-foreground">{{ t('cashWallet.split', { count: pockets.length }) }}</p>
        <Button type="button" variant="outline" class="h-10 w-full" @click="mergeOpen = true">{{ t('cashWallet.merge') }}</Button>
      </div>
    </div>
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
