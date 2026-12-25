<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { CircleAlert, CircleHelp, House, RefreshCw, ShieldAlert, Vault } from 'lucide-vue-next'

import { usePriceRefresh } from '@/features/price-refresh'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

import type { AttentionItem } from '../../lib/capital-attention'
import CardHead from './CardHead.vue'

/**
 * «Требует внимания» of «Капитал» (owner, 27.11; Q37): what makes the figures above less true, one row each with its
 * way out — the account to open, «Перенести» for a deposit kept outside a bank, or «Обновить» for the rates. The page shows the card only when it lists something.
 */
const props = defineProps<{ items: AttentionItem[] }>()
const emit = defineEmits<{ attach: [store: { id: string; name: string; currency: string | undefined }] }>()
const { t } = useI18n()
const refresh = usePriceRefresh()

const ICON = {
  stale: House,
  rates: RefreshCw,
  syncFailed: CircleAlert,
  unknown: CircleHelp,
  looseDeposit: Vault,
  cryptoRisks: ShieldAlert,
} as const

/** The account the row is about, or «Курсы и цены». */
const title = (item: AttentionItem) => {
  if (item.kind === 'rates') return t('capitalScreen.attention.rates')
  if (item.kind === 'cryptoRisks') return t('capitalScreen.attention.cryptoRisks')
  return item.name
}

/** What is wrong, in one line. */
function subtitle(item: AttentionItem): string {
  switch (item.kind) {
    case 'stale':
      return item.months === null
        ? t('capitalScreen.attention.staleNever')
        : t('capitalScreen.attention.stale', { months: item.months })
    case 'rates':
      return item.asOf
        ? t('capitalScreen.attention.ratesAsOf', { date: formatDayMonth(item.asOf) })
        : t('capitalScreen.attention.ratesNever')
    case 'syncFailed':
      return item.error
        ? t('capitalScreen.attention.syncFailed', { error: item.error })
        : t('capitalScreen.attention.syncFailedPlain')
    case 'looseDeposit':
      return t('capitalScreen.attention.looseDeposit')
    case 'cryptoRisks':
      return item.danger
        ? t('capitalScreen.attention.cryptoRisksCount', { count: item.count, danger: item.danger })
        : t('capitalScreen.attention.cryptoRisksOnly', { count: item.count })
    case 'unknown':
      return item.assets.length
        ? t('capitalScreen.attention.unknownAssets', { assets: item.assets.join(', ') })
        : t('capitalScreen.attention.unknownUnread')
  }
}

type AccountItem = Exclude<AttentionItem, { kind: 'rates' | 'looseDeposit' | 'cryptoRisks' }>
/** The rows about an account open it; the rates row refreshes them (it comes last: it concerns everything). */
const accounts = computed(() => props.items.filter((item): item is AccountItem => item.kind !== 'rates' && item.kind !== 'looseDeposit' && item.kind !== 'cryptoRisks'))
/** Deposits kept outside a bank: «Перенести» opens the sheet in place. */
const loose = computed(() => props.items.filter((item) => item.kind === 'looseDeposit'))
const risks = computed(() => props.items.find((item) => item.kind === 'cryptoRisks') ?? null)
const rates = computed(() => props.items.find((item) => item.kind === 'rates') ?? null)
const keyOf = (item: AccountItem) => `${item.kind}:${item.storeId}`
</script>

<template>
  <Card flush class="overflow-hidden" data-capital-attention>
    <CardHead :title="t('capitalScreen.attention.title')" />
    <div class="divide-y divide-border border-t border-border">
      <div v-for="item in accounts" :key="keyOf(item)" class="flex items-center gap-3 px-4" :data-attention="item.kind">
        <ListRow class="min-w-0 flex-1" :title="title(item)" :subtitle="subtitle(item)" :icon="ICON[item.kind]" />
        <Button as-child variant="outline" size="sm" class="shrink-0">
          <RouterLink :to="{ name: 'wallet', params: { id: item.storeId } }" data-attention-open>
            {{ t('capitalScreen.attention.open') }}
          </RouterLink>
        </Button>
      </div>
      <div v-for="item in loose" :key="`loose:${item.storeId}`" class="flex items-center gap-3 px-4" data-attention="looseDeposit">
        <ListRow class="min-w-0 flex-1" :title="item.name" :subtitle="subtitle(item)" :icon="ICON.looseDeposit" />
        <Button
          variant="outline"
          size="sm"
          class="shrink-0"
          data-attention-attach
          @click="emit('attach', { id: item.storeId, name: item.name, currency: item.currency })"
        >
          {{ t('capitalScreen.attention.attach') }}
        </Button>
      </div>
      <div v-if="risks" class="flex items-center gap-3 px-4" data-attention="cryptoRisks">
        <ListRow class="min-w-0 flex-1" :title="title(risks)" :subtitle="subtitle(risks)" :icon="ICON.cryptoRisks" />
        <Button as-child variant="outline" size="sm" class="shrink-0">
          <RouterLink :to="{ name: 'crypto-positions' }" data-attention-open>{{ t('capitalScreen.attention.open') }}</RouterLink>
        </Button>
      </div>
      <div v-if="rates" class="flex items-center gap-3 px-4" data-attention="rates">
        <ListRow class="min-w-0 flex-1" :title="title(rates)" :subtitle="subtitle(rates)" :icon="ICON.rates" />
        <Button variant="outline" size="sm" class="shrink-0" :disabled="refresh.isPending.value" data-attention-refresh @click="refresh.mutate()">
          {{ t('capitalScreen.attention.refresh') }}
        </Button>
      </div>
    </div>
  </Card>
</template>
