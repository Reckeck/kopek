<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Gauge, Wrench } from 'lucide-vue-next'

import { MileageDialog, ServiceDoneDialog } from '@/features/vehicle-service'
import { formatDate, formatQuantity } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { nextServiceOf } from '../../lib/vehicle-facts'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * A car's page (board 388040 «Скоро», owner Q75): the mileage and the day it was read, the next service by date or
 * mileage with what is left to it, and «Обновить пробег» / «ТО пройдено» (the vehicle commands). The papers and
 * intervals are edited in «Объект».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const mileageOpen = ref(false)
const serviceOpen = ref(false)

const car = computed(() => props.store.property?.car ?? null)
const km = (value: number) => `${formatQuantity(value, 0)} ${t('car.km')}`
const day = (iso: string) => formatDate(`${iso}T12:00`)
const mileage = computed(() => {
  const value = car.value?.mileage_km
  if (value === null || value === undefined) return t('vehicleCard.noMileage')
  return car.value?.mileage_at ? t('vehicleCard.mileageAt', { km: km(value), date: day(car.value.mileage_at) }) : km(value)
})
const next = computed(() => nextServiceOf(car.value, localDate(new Date())))
const nextText = computed(() => {
  const service = next.value
  if (!service) return t('vehicleCard.noService')
  const parts = [service.date ? day(service.date) : null, service.km !== null ? km(service.km) : null].filter(Boolean)
  const when = parts.join(` ${t('vehicleCard.or')} `)
  return service.kmLeft !== null && service.kmLeft > 0 ? `${when} · ${t('car.kmLeft', { km: km(service.kmLeft) })}` : when
})
</script>

<template>
  <Card flush class="overflow-hidden" data-vehicle-card data-tour="account-vehicle">
    <AccountCardHead :title="t('vehicleCard.title')" />
    <div class="divide-y divide-border">
      <div class="flex min-h-16 items-center gap-3 px-4 py-3">
        <IconBadge :icon="Gauge" size="row" />
        <div class="grid min-w-0 flex-1 gap-0.5">
          <p class="truncate text-sm font-medium">{{ t('car.mileageNow') }}</p>
          <p class="truncate text-xs text-muted-foreground" data-vehicle-mileage>{{ mileage }}</p>
        </div>
      </div>
      <div class="flex min-h-16 items-center gap-3 px-4 py-3">
        <IconBadge :icon="Wrench" size="row" />
        <div class="grid min-w-0 flex-1 gap-0.5">
          <p class="truncate text-sm font-medium" :class="next?.due && 'text-destructive'">{{ t('car.nextService') }}</p>
          <p class="line-clamp-2 text-xs text-muted-foreground" data-vehicle-next>{{ nextText }}</p>
        </div>
      </div>
    </div>
    <ButtonRow class="px-4 pt-1 pb-4">
      <Button variant="outline" class="h-10" data-vehicle-mileage-update @click="mileageOpen = true">{{ t('car.updateMileage') }}</Button>
      <Button variant="outline" class="h-10" data-vehicle-service-done @click="serviceOpen = true">{{ t('car.serviceDone') }}</Button>
    </ButtonRow>
    <MileageDialog v-model:open="mileageOpen" :store="props.store" />
    <ServiceDoneDialog v-model:open="serviceOpen" :store="props.store" />
  </Card>
</template>
