<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { Skeleton } from '@/shared/ui/skeleton'

import { useUtilityLink } from '../model/use-utility-link'
import { useUtilityOverview } from '../model/use-utility-overview'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/**
 * The month's bill (boards 482279, 1029216, 483684): «ЖКХ · Квартира», what it comes to («≈» while a meter is
 * unread), the month it is for and the day it is due (red once overdue); «Показания» (only with a meter) and «Оплатить»
 * open the utilities page's sheets.
 * Renders nothing when the property has no active bill items. `inPlace`: the sheets open over the page the card is on
 * (a home's page, Q74), not on «Коммунальные»; `openProperty` adds «Открыть объект ›» to the head (the overview of
 * every property on «Коммунальные»).
 */
const props = defineProps<{ propertyId?: string; inPlace?: boolean; openProperty?: boolean }>()
const link = useUtilityLink(props)
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

const month = computed(() => formatMonthKey(view.period.value, { month: 'long' }).toLowerCase())
const head = computed(() => t('utilitiesScreen.bill.for', { month: month.value }))
const dueNote = computed(() => {
  if (view.paid.value) return t('utilitiesScreen.bill.paid')
  const { date, overdue } = view.due.value
  if (!date) return ''
  return t(overdue ? 'utilitiesScreen.bill.overdue' : 'utilitiesScreen.bill.due', { date: formatDayMonth(`${date}T12:00`) })
})
const late = computed(() => view.due.value.overdue && !view.paid.value)
const total = computed(() => view.bill.data.value?.total ?? null)
</script>

<template>
  <section v-if="view.pending.value" class="h-43 rounded-xl border border-border bg-card" aria-hidden="true" />
  <section v-else-if="view.property.value" class="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-5" data-utility-bill-card>
    <div class="grid min-w-0 gap-0.5">
      <div class="flex min-w-0 items-center justify-between gap-3">
        <p class="truncate text-sm text-muted-foreground">{{ t('utilitiesScreen.bill.head', { name: view.property.value.name }) }}</p>
        <RouterLink
          v-if="props.openProperty"
          :to="{ name: 'wallet', params: { id: view.property.value.id } }"
          :class="[CARD_HEAD_LINK, 'pointer-coarse:-my-2.5 pointer-coarse:py-2.5']"
          data-utility-open-property
          data-tour="utilities-open"
        >
          {{ t('propertyUtilities.openProperty') }}<ChevronRight class="size-4" />
        </RouterLink>
      </div>
      <p class="figure truncate">
        <Skeleton v-if="total === null" class="my-1 h-6.5 w-32" />
        <template v-else>
          <template v-if="view.bill.data.value?.estimated">≈ </template>
          <Money :amount="total" :currency="view.currency.value" :decimals="0" />
        </template>
      </p>
      <p class="truncate text-sm text-muted-foreground" data-utility-bill-note>
        {{ head }}<template v-if="dueNote">
          · <span :class="{ 'text-destructive': late }" :data-overdue="late ? '' : undefined" data-utility-bill-due>{{ dueNote }}</span>
        </template>
      </p>
    </div>
    <ButtonRow>
      <Button v-if="view.hasMeters.value" as-child :variant="view.paid.value ? 'default' : 'outline'">
        <RouterLink :to="link({ meter: '1' })" data-utility-readings>{{ t('utilitiesScreen.bill.readings') }}</RouterLink>
      </Button>
      <Button as-child :variant="view.paid.value && view.hasMeters.value ? 'outline' : 'default'">
        <RouterLink :to="link({ bill: '1' })" data-utility-pay>{{ t('utilitiesScreen.bill.pay') }}</RouterLink>
      </Button>
    </ButtonRow>
  </section>
</template>
