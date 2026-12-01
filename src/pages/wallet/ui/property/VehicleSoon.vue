<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bell, ChevronRight, Shield } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatQuantity } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { nextServiceOf } from '../../lib/vehicle-facts'
import { osagoOf } from '../../lib/vehicle-log'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * «Скоро» of a car (board «Account — Vehicle»): the ОСАГО with its end and price (opens the ОСАГО sheet) and the next
 * service by mileage or date (opens «Обслуживание»).
 */
const props = defineProps<{ car: CarInfo | null }>()
const emit = defineEmits<{ osago: []; service: [] }>()
const { t } = useI18n()

const osago = computed(() => osagoOf(props.car))
const osagoText = computed(() => (osago.value ? t('vehicleLog.until', { date: formatDayMonth(osago.value.validTo) }) : t('vehicleLog.osagoNone')))
const next = computed(() => nextServiceOf(props.car, localDate(new Date())))
const nextText = computed(() => {
  const service = next.value
  if (!service) return t('vehicleCard.noService')
  const byKm = service.kmLeft !== null && service.kmLeft > 0 ? t('vehicleLog.inKm', { km: formatQuantity(service.kmLeft, 0) }) : null
  const byDate = service.date ? t('vehicleLog.byDate', { date: formatDayMonth(service.date) }) : null
  return [byKm, byDate].filter(Boolean).join(` ${t('vehicleCard.or')} `)
})
const ROW = 'h-auto min-h-16 w-full justify-start gap-3 rounded-none px-4 py-3 text-left font-normal whitespace-normal'
</script>

<template>
  <Card flush class="overflow-hidden" data-vehicle-soon>
    <AccountCardHead :title="t('vehicleLog.soon')" />
    <div class="divide-y divide-border">
      <Button variant="ghost" :class="ROW" data-vehicle-osago-row @click="emit('osago')">
        <IconBadge :icon="Shield" size="row" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="truncate text-sm font-medium">{{ t('vehicleLog.osago') }}</span>
          <span class="truncate text-xs text-muted-foreground">{{ osagoText }}</span>
        </span>
        <span v-if="osago?.amount" class="shrink-0 text-sm font-medium tabular-nums">≈ <Money :amount="osago.amount" :currency="osago.currency" :decimals="0" /></span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
      <Button variant="ghost" :class="ROW" data-vehicle-next-row @click="emit('service')">
        <IconBadge :icon="Bell" size="row" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="truncate text-sm font-medium">{{ t('vehicleLog.nextService') }}</span>
          <span class="truncate text-xs text-muted-foreground" data-vehicle-next>{{ nextText }}</span>
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </div>
  </Card>
</template>
