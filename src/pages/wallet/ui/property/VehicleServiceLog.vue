<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Droplet, Settings } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatQuantity, dateFormat } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { newestServices } from '../../lib/vehicle-log'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * «Обслуживание» of a car (board «Account — Vehicle»): the latest log lines (day · mileage · price) and the month's
 * fuel from the car's linked operations; «Все» opens the whole log in place.
 */
const props = defineProps<{ car: CarInfo | null; costs: CarCosts | null }>()
const { t } = useI18n()
const SHORT = 3
const all = ref(false)
const log = computed(() => newestServices(props.car, all.value ? undefined : SHORT))
const hasMore = computed(() => (props.car?.service_log?.length ?? 0) > SHORT)
const km = (value: number) => `${formatQuantity(value, 0)} ${t('car.km')}`
const lineOf = (entry: ServiceEntry) => [formatDayMonth(`${entry.date}T12:00`), entry.mileage != null ? km(entry.mileage) : null].filter(Boolean).join(' · ')
const fuel = computed(() => (props.costs && props.costs.fuel_count > 0 ? props.costs : null))
const fuelLine = computed(() =>
  t('vehicleLog.fuelLine', { month: dateFormat({ month: 'long' }).format(new Date()), count: fuel.value?.fuel_count ?? 0 }),
)
</script>

<template>
  <Card flush class="overflow-hidden" data-vehicle-log>
    <AccountCardHead :title="t('vehicleLog.title')" :link="hasMore ? (all ? t('vehicleLog.less') : t('vehicleLog.all')) : undefined" @link="all = !all" />
    <p v-if="!log.length && !fuel" class="px-4 pb-4 text-sm text-muted-foreground" data-vehicle-log-empty>{{ t('vehicleLog.empty') }}</p>
    <div class="divide-y divide-border">
      <div v-for="entry in log" :key="entry.id" class="flex min-h-16 items-center gap-3 px-4 py-3" data-vehicle-log-row>
        <IconBadge :icon="Settings" size="row" />
        <div class="grid min-w-0 flex-1 gap-0.5">
          <p class="truncate text-sm font-medium">{{ entry.work || t('vehicleLog.service') }}</p>
          <p class="truncate text-xs text-muted-foreground">{{ lineOf(entry) }}</p>
        </div>
        <Money v-if="entry.amount" :amount="`-${entry.amount}`" :currency="entry.currency" :decimals="0" class="shrink-0 text-sm font-medium" />
      </div>
      <div v-if="fuel" class="flex min-h-16 items-center gap-3 px-4 py-3" data-vehicle-fuel>
        <IconBadge :icon="Droplet" size="row" />
        <div class="grid min-w-0 flex-1 gap-0.5">
          <p class="truncate text-sm font-medium">{{ t('vehicleLog.fuel') }}</p>
          <p class="truncate text-xs text-muted-foreground">{{ fuelLine }}</p>
        </div>
        <Money :amount="`-${fuel.fuel_month}`" :currency="fuel.currency" :decimals="0" class="shrink-0 text-sm font-medium" />
      </div>
    </div>
  </Card>
</template>
