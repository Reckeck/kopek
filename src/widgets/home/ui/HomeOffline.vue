<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useOnline } from '@vueuse/core'
import { useQuery } from '@tanstack/vue-query'
import { WifiOff } from 'lucide-vue-next'

import { usePriceRefresh } from '@/features/price-refresh'
import { call } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

/**
 * Board 399866: offline everything still works, so the banner only says the rates are old
 * («Нет сети. Курсы от 17 ноября — суммы по крипте могут отличаться.») and offers to refresh.
 */
const { t } = useI18n()
const online = useOnline()
// Deduped with the shell's identical query.
const summary = useQuery({ queryKey: ['summary'], queryFn: () => call<PortfolioSummary>('get_summary'), staleTime: 60_000 })
const asOf = computed(() => summary.data.value?.prices_as_of ?? null)
const refresh = usePriceRefresh()
</script>

<template>
  <div v-if="!online" class="flex items-start gap-3 rounded-lg bg-muted p-4 text-sm" role="status" data-home-offline>
    <WifiOff class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    <p class="min-w-0 flex-1">
      {{ asOf ? t('homeScreen.offline.text', { date: formatDayMonth(asOf) }) : t('homeScreen.offline.noRates') }}
    </p>
    <Button variant="ghost" size="sm" class="-my-1.5 shrink-0" :disabled="refresh.isPending.value" @click="refresh.mutate()">
      {{ t('homeScreen.offline.refresh') }}
    </Button>
  </div>
</template>
