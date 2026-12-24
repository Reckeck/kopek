<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { MonthChips, hasMovableMeters } from '@/features/utility-month'
import { Money } from '@/entities/currency'
import { formatMonthKey } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { TEXT_LINK } from '@/shared/ui/interactive'
import { Skeleton } from '@/shared/ui/skeleton'

import type { MonthItemRow } from '../lib/month-rows'
import { utilityHereLink } from '../lib/utility-link'
import { usePropertyMonth } from '../model/use-property-month'
import RentMonthRow from './RentMonthRow.vue'
import UtilityMonthRow from './UtilityMonthRow.vue'

/**
 * «ЖКХ и аренда · ноябрь» on a home's page (mockup U2): the last months as chips with their state, and for the picked
 * month a row per item of the bill — the rent among them, due by its own day — saying plainly what became of it (a tap
 * opens the month sheet, the one way to it), with what is paid and what is left in the head while there is more than one
 * line. The month has one «Оплатить» while a line is due (owner 18.12: every action in one place); «Внести» opens the
 * sheet on the readings; «История ›» shows only with a meter.
 */
const props = defineProps<{ propertyId: string }>()
const { t } = useI18n()
const route = useRoute()
const month = usePropertyMonth(() => props.propertyId)
const { picked, totals } = month
const billDue = computed(() => month.rows.value.some((row) => row.status.kind === 'due'))
const singleLine = computed(() => month.rows.value.length === 1)
/** The sheet offers the rent move itself next to its one-rate meters; elsewhere the rent row's «⋯» does. */
const rentMoveInRow = computed(() => !hasMovableMeters(month.bill.value?.lines ?? []))

const accountOf = (row: MonthItemRow) => month.accountOf(row.status.kind === 'paid' ? row.status.tx : null)

const title = computed(() => t('utilityStatus.title', { month: formatMonthKey(picked.value, { month: 'long' }).toLowerCase() }))
const here = (sheet: Record<string, string>) => utilityHereLink(sheet, route.query)
</script>

<template>
  <Card flush class="min-w-0" data-utility-month-block>
    <div class="grid gap-3 p-4">
    <h3 class="min-w-0 truncate text-base font-medium">{{ title }}</h3>
    <p v-if="!singleLine" class="flex min-h-5 flex-wrap gap-x-3 text-sm tabular-nums text-muted-foreground" data-utility-totals>
      <template v-if="month.bill.value">
        <span v-if="totals.paid > 0 || totals.toPay === 0">
          {{ t('utilityStatus.paidTotal') }} <Money :amount="totals.paid" :currency="month.currency.value" :decimals="0" />
        </span>
        <span v-if="totals.toPay > 0">
          {{ t('utilityStatus.toPayTotal') }} <template v-if="totals.estimated">≈ </template><Money :amount="totals.toPay" :currency="month.currency.value" :decimals="0" />
        </span>
      </template>
    </p>
    <MonthChips v-model="picked" :statuses="month.statuses.value" />
    <ul class="flex min-h-16 flex-col divide-y divide-border border-t border-border" data-utility-rows>
      <template v-if="month.bill.value">
        <template v-for="row in month.rows.value" :key="row.line.item.id">
          <RentMonthRow
            v-if="'housing' in row.line.item.kind"
            :row="row"
            :period="picked"
            :account="accountOf(row)"
            :due="month.dueOf(row.line)"
            :overdue="month.overdueOf(row)"
            :offer-move="rentMoveInRow"
          />
          <UtilityMonthRow v-else :row="row" :period="picked" :account="accountOf(row)" :due="month.dueOf(row.line)" :overdue="month.overdueOf(row)" />
        </template>
      </template>
      <template v-else>
        <li v-for="index in 3" :key="index" class="py-3" aria-hidden="true"><Skeleton class="h-10 w-full" /></li>
      </template>
    </ul>
    <div class="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
      <Button v-if="billDue" as-child variant="outline" class="text-foreground">
        <RouterLink :to="here({ bill: picked })" data-utility-pay data-tour="rent-pay">{{ t('utilityStatus.payBill') }}</RouterLink>
      </Button>
      <RouterLink v-if="month.hasMeters.value" :to="here({ history: '1' })" :class="[TEXT_LINK, 'touch-hit-xl']" data-utility-history-open>
        {{ t('utilitiesScreen.meters.history') }} ›
      </RouterLink>
      <RouterLink :to="here({ item: 'new' })" :class="[TEXT_LINK, 'touch-hit-xl ms-auto']" data-utility-add>{{ t('utilityStatus.addItem') }}</RouterLink>
    </div>
    </div>
  </Card>
</template>
