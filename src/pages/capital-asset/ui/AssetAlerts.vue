<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bell, ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { PriceAlertDialog } from '@/features/price-alert-edit'
import { useAreas } from '@/shared/lib/areas'
import { formatPct } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'
import { IconBadge } from '@/shared/ui/icon-badge'

import type { AssetView } from '../model/use-asset-view'
import AssetCardHead from './AssetCardHead.vue'

/**
 * «Оповещения · Добавить ›» (board 1017793): the price alerts on this coin — «Выше 9 000 000 ₽», once or every time,
 * and how far the price is from it; a row opens the alert, «Добавить» a new one for this coin (Price alert, 1018031).
 * A new alert is the advanced level's; the alerts the coin has stay, and a coin with none shows no card at the simple level (D2).
 */
const props = defineProps<{ view: AssetView }>()
const { t } = useI18n()

const price = computed(() => Number(props.view.holdings.data.value?.rows[0]?.price_base ?? 0))
const base = computed(() => props.view.currency.value.toLowerCase())
/** «+6,9 % до цели» when the alert is in the base currency and today's price is known. */
function distance(alert: PriceAlert): string | null {
  if (!price.value || alert.currency.toLowerCase() !== base.value) return null
  return t('assetScreen.alerts.distance', { pct: formatPct((Number(alert.price) / price.value - 1) * 100, { signed: true, decimals: 1 }) })
}
const rows = computed(() =>
  props.view.watching.value.map((alert) => ({
    alert,
    note: [alert.repeats ? t('assetScreen.alerts.repeats') : t('assetScreen.alerts.once'), distance(alert)].filter(Boolean).join(' · '),
  })),
)

const areas = useAreas()
const canAdd = computed(() => areas.on.value.advanced)
/** The simple level cannot tell yet whether the card stays: a skeleton of its height holds the place (rule 17). */
const undecided = computed(() => !areas.known.value || props.view.alerts.isPending.value)
const open = ref(false)
const editing = ref<PriceAlert | null>(null)
function show(alert: PriceAlert | null) {
  editing.value = alert
  open.value = true
}
</script>

<template>
  <Card v-if="canAdd || rows.length" flush class="overflow-hidden" data-tour="asset-alerts" data-asset-alerts>
    <AssetCardHead :title="t('assetScreen.alerts.title')">
      <template #action>
        <Button v-if="canAdd" variant="ghost" size="sm" class="-mr-2 shrink-0 gap-0.5 text-sm text-muted-foreground" data-asset-alert-add @click="show(null)">
          {{ t('assetScreen.alerts.add') }}<ChevronRight />
        </Button>
      </template>
    </AssetCardHead>
    <div v-if="rows.length" class="divide-y divide-border">
      <Button
        v-for="entry in rows"
        :key="entry.alert.id"
        variant="ghost"
        size="block"
        class="min-h-16 w-full gap-3 rounded-none px-4"
        :class="!entry.alert.active && 'opacity-60'"
        :data-asset-alert="entry.alert.id"
        @click="show(entry.alert)"
      >
        <IconBadge :icon="Bell" size="md" />
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-base font-medium tabular-nums">
            {{ entry.alert.condition === 'above' ? t('assetScreen.alerts.above') : t('assetScreen.alerts.below') }}
            <Money :amount="entry.alert.price" :currency="entry.alert.currency" :decimals="0" />
          </span>
          <span class="truncate text-sm text-muted-foreground">{{ entry.note }}</span>
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </Button>
    </div>
    <p v-else class="px-4 pb-4 text-sm text-muted-foreground">{{ t('assetScreen.alerts.empty') }}</p>
    <PriceAlertDialog v-model:open="open" :alert="editing" :preset="{ symbol: props.view.asset.value.symbol, price: '' }" />
  </Card>
  <Skeleton v-else-if="undecided" class="h-24 rounded-xl" data-asset-alerts-pending />
</template>
