<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Droplet, Gauge, Zap } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { type MeterRow, meterIconOf } from '../lib/utility-rows'
import { useUtilityLink } from '../model/use-utility-link'
import { useUtilityOverview } from '../model/use-utility-overview'
import UtilityCardHead from './UtilityCardHead.vue'
import UtilityRow from './UtilityRow.vue'

/**
 * «Счётчики» (boards 482279, 1029216, 483684): each meter with its reading and what it used, the month's sum — red with
 * «необычно много» when the month is far above the usual. A row opens the meter's card; «История ›» the readings.
 * Renders nothing without meters.
 */
/** `inPlace`: the sheets open over the page the card is on (a home's page, Q74), not on «Коммунальные». */
const props = defineProps<{ propertyId?: string; inPlace?: boolean }>()
const link = useUtilityLink(props)
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

const ICONS = { water: Droplet, power: Zap, other: Gauge } as const
const quantity = (value: string) => formatQuantity(value, 3)
function subtitle(row: MeterRow) {
  if (row.reading === null) return t('utilitiesScreen.meters.unread')
  const read = `${quantity(row.reading)} ${row.unit}`
  if (row.consumption === null) return read
  const used = `+${quantity(row.consumption)}`
  return row.anomaly ? `${read} · ${used}` : `${read} · ${t('utilitiesScreen.meters.perMonth', { used })}`
}
</script>

<template>
  <Card v-if="view.meters.value.length" flush class="overflow-hidden" data-utility-meters>
    <UtilityCardHead :title="t('utilitiesScreen.meters.title')" :link="t('utilitiesScreen.meters.history')" :to="link({ history: '1' })" />
    <div class="divide-y divide-border">
      <UtilityRow
        v-for="row in view.meters.value"
        :key="row.item.id"
        :to="link({ item: row.item.id })"
        :backdate="link({ backdate: row.item.id })"
        :item-id="row.item.id"
        :title="row.item.name"
        :subtitle="subtitle(row)"
        :icon="ICONS[meterIconOf(row.unit)]"
        :negative="row.anomaly"
        :sum="row.amount === null ? null : { amount: row.amount, currency: row.item.currency }"
      >
        <template #value>
          <span class="grid justify-items-end">
            <span v-if="row.amount === null" class="text-muted-foreground">—</span>
            <Money v-else :amount="row.amount" :currency="row.item.currency" :decimals="0" />
            <span v-if="row.anomaly" class="text-xs font-normal text-muted-foreground">{{ t('utilitiesScreen.meters.unusual') }}</span>
          </span>
        </template>
      </UtilityRow>
    </div>
  </Card>
</template>
