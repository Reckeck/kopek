<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info, Pencil, Settings, TrendingUp } from 'lucide-vue-next'

import { RevalueDialog } from '@/features/property-revalue'
import { MileageDialog, OsagoDialog, ServiceRecordDialog, useVehicleCosts } from '@/features/vehicle-service'
import { formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import { costWorthShowing } from '../../lib/vehicle-log'
import VehicleServiceLog from './VehicleServiceLog.vue'
import VehicleSoon from './VehicleSoon.vue'

/**
 * A car's page under its sum (boards «Account — Vehicle» phone 388040 / desktop 1023646, ADR 09): the chips
 * «Запись ТО» (the «Обслуживание» sheet, board «Vehicle service»), «Пробег» and «Оценка» (board «Revalue»), then «Скоро» (ОСАГО, next service),
 * «Обслуживание» (the log and the month's fuel) and what owning the car costs. One reading column (owner, 27.11).
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const recordOpen = ref(false)
const mileageOpen = ref(false)
const osagoOpen = ref(false)
const revalueOpen = ref(false)
const car = computed(() => props.store.property?.car ?? null)
const costs = useVehicleCosts(() => props.store.id)
const cost = computed(() => (costWorthShowing(costs.data.value) ? costs.data.value : null))
const costText = computed(() => {
  const value = cost.value
  if (!value) return ''
  const month = formatMoney(value.per_month, { currency: value.currency, decimals: 0 })
  if (!value.per_km) return t('vehicleLog.costMonth', { month })
  return t('vehicleLog.costMonthKm', { month, km: formatMoney(value.per_km, { currency: value.currency, decimals: 1 }) })
})
const CHIP = 'h-9 gap-1.5 rounded-full bg-card px-3 [&_svg]:text-muted-foreground'
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-vehicle-card data-tour="account-vehicle">
    <div class="flex flex-wrap gap-2" data-vehicle-actions>
      <Button variant="outline" :class="CHIP" data-vehicle-record-open @click="recordOpen = true">
        <Settings class="size-5" />{{ t('vehicleLog.recordChip') }}
      </Button>
      <Button variant="outline" :class="CHIP" data-vehicle-mileage-update @click="mileageOpen = true">
        <Pencil class="size-5" />{{ t('vehicleLog.mileageChip') }}
      </Button>
      <Button variant="outline" :class="CHIP" data-vehicle-revalue @click="revalueOpen = true">
        <TrendingUp class="size-5" />{{ t('vehicleLog.revalueChip') }}
      </Button>
    </div>
    <VehicleSoon :car="car" @osago="osagoOpen = true" @service="recordOpen = true" />
    <VehicleServiceLog :car="car" :costs="costs.data.value ?? null" />
    <p v-if="cost" class="flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm" data-vehicle-cost>
      <Info class="size-4 shrink-0 text-muted-foreground" />
      <!-- money: plain — two sums inside one sentence («≈ 9 300 ₽ в месяц, или 6,2 ₽ за километр») -->
      {{ costText }}
    </p>
    <ServiceRecordDialog v-model:open="recordOpen" :store="props.store" />
    <MileageDialog v-model:open="mileageOpen" :store="props.store" />
    <OsagoDialog v-model:open="osagoOpen" :store="props.store" />
    <RevalueDialog v-model:open="revalueOpen" :store-id="props.store.id" />
  </div>
</template>
