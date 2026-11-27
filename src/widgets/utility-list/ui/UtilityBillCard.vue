<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { Skeleton } from '@/shared/ui/skeleton'

import { utilityLink } from '../lib/utility-link'
import { useUtilityOverview } from '../model/use-utility-overview'

/**
 * The month's bill (boards 482279, 1029216, 483684): «ЖКХ · Квартира», what it comes to («≈» while a meter is
 * unread), the month it is for and the day it is due; «Показания» and «Оплатить» open the utilities page's sheets.
 * Renders nothing when the property has no active bill items.
 */
const props = defineProps<{ propertyId?: string }>()
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

const month = computed(() => formatMonthKey(view.period, { month: 'long' }).toLowerCase())
const note = computed(() => {
  const head = t('utilitiesScreen.bill.for', { month: month.value })
  if (view.paid.value) return `${head} · ${t('utilitiesScreen.bill.paid')}`
  return view.due.value ? `${head} · ${t('utilitiesScreen.bill.due', { date: formatDayMonth(`${view.due.value}T12:00`) })}` : head
})
const total = computed(() => view.bill.data.value?.total ?? null)
</script>

<template>
  <section v-if="view.pending.value" class="h-43 rounded-xl bg-warning-soft" aria-hidden="true" />
  <section v-else-if="view.property.value" class="grid min-w-0 gap-4 rounded-xl bg-warning-soft p-5" data-utility-bill-card>
    <div class="grid min-w-0 gap-0.5">
      <p class="truncate text-sm text-muted-foreground">{{ t('utilitiesScreen.bill.head', { name: view.property.value.name }) }}</p>
      <p class="figure truncate">
        <Skeleton v-if="total === null" class="my-1 h-6.5 w-32" />
        <template v-else>
          <template v-if="view.bill.data.value?.estimated">≈ </template>
          <Money :amount="total" :currency="view.currency.value" :decimals="0" />
        </template>
      </p>
      <p class="truncate text-sm text-muted-foreground">{{ note }}</p>
    </div>
    <ButtonRow>
      <Button as-child class="h-11 text-base">
        <RouterLink :to="utilityLink({ meter: '1' }, props.propertyId)" data-utility-readings>{{ t('utilitiesScreen.bill.readings') }}</RouterLink>
      </Button>
      <Button as-child variant="outline" class="h-11 bg-card text-base">
        <RouterLink :to="utilityLink({ bill: '1' }, props.propertyId)" data-utility-pay>{{ t('utilitiesScreen.bill.pay') }}</RouterLink>
      </Button>
    </ButtonRow>
  </section>
</template>
