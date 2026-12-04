<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { MonthChips } from '@/features/utility-month'
import { Money } from '@/entities/currency'
import { formatMonthKey } from '@/shared/lib/format'
import { Card, CARD_HEAD_LINK } from '@/shared/ui/card'
import { TEXT_LINK } from '@/shared/ui/interactive'
import { Skeleton } from '@/shared/ui/skeleton'

import { utilityHereLink } from '../lib/utility-link'
import { usePropertyMonth } from '../model/use-property-month'
import UtilityMonthRow from './UtilityMonthRow.vue'

/**
 * «ЖКХ и аренда · ноябрь» on a home's page (mockup U2): the last months as chips with their state, and for the picked
 * month a row per item saying plainly what became of it, with what is paid and what is left in the head. «Оплатить»
 * and «Внести» open the month sheet on that month.
 */
const props = defineProps<{ propertyId: string }>()
const { t } = useI18n()
const route = useRoute()
const month = usePropertyMonth(() => props.propertyId)
const { picked, totals } = month

const title = computed(() => t('utilityStatus.title', { month: formatMonthKey(picked.value, { month: 'long' }).toLowerCase() }))
const here = (sheet: Record<string, string>) => utilityHereLink(sheet, route.query)
</script>

<template>
  <Card flush class="min-w-0" data-utility-month-block>
    <div class="grid gap-3 p-4">
    <div class="flex min-w-0 items-center justify-between gap-3">
      <h3 class="min-w-0 truncate text-base font-medium">{{ title }}</h3>
      <RouterLink :to="here({ bill: picked })" :class="[CARD_HEAD_LINK, 'pointer-coarse:-my-2.5 pointer-coarse:py-2.5']" data-utility-open-month>
        {{ t('utilityStatus.open') }}<ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <p class="flex min-h-5 flex-wrap gap-x-3 text-sm tabular-nums text-muted-foreground" data-utility-totals>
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
        <UtilityMonthRow
          v-for="row in month.rows.value"
          :key="row.line.item.id"
          :row="row"
          :period="picked"
          :account="month.accountOf(row.status.kind === 'paid' ? row.status.tx : null)"
          :due="month.due.value"
        />
      </template>
      <template v-else>
        <li v-for="index in 3" :key="index" class="py-3" aria-hidden="true"><Skeleton class="h-10 w-full" /></li>
      </template>
    </ul>
    <div class="flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <RouterLink :to="here({ history: '1' })" :class="TEXT_LINK" data-utility-history-open>{{ t('utilitiesScreen.meters.history') }} ›</RouterLink>
      <RouterLink :to="here({ item: 'new' })" :class="TEXT_LINK" data-utility-add>{{ t('utilityStatus.addItem') }}</RouterLink>
    </div>
    </div>
  </Card>
</template>
