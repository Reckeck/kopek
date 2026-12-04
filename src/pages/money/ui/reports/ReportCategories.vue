<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatMoney, formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { DONUT_TONES, DonutChart } from '@/shared/ui/donut-chart'
import { SectionState } from '@/shared/ui/section-state'

import { REST_KEY } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/** «Категории»: the month's spending as a ring with the total in it, and beside it every slice with its sum and share. */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const categories = useCategories()
const currency = computed(() => props.screen.currency.value)
const shares = computed(() => props.screen.categories.value)
const total = computed(() => shares.value.reduce((sum, share) => sum + share.value, 0))
const slices = computed(() => shares.value.map((share) => ({ key: share.key, value: share.value })))
const name = (key: string) =>
  key === REST_KEY ? t('budgetReports.categories.rest') : categoryKeyLabel(key, categories.data.value, t)
const summary = computed(() =>
  t('budgetReports.categories.summary', {
    total: formatMoney(total.value, { currency: currency.value, decimals: 0 }),
    list: shares.value.map((share) => `${name(share.key)} ${formatPct(share.share, { decimals: 0 })}`).join(', '),
  }),
)
</script>

<template>
  <SectionState
    :loading="props.screen.queries.categories.isPending.value"
    :error="props.screen.queries.categories.error.value"
    :empty="!shares.length"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.categories.refetch()"
  >
    <Card class="grid items-center gap-5 @xl:grid-cols-[11.25rem_minmax(0,1fr)]" data-report-categories>
      <p class="text-sm font-medium @xl:col-span-2">{{ t('budgetReports.categories.title') }}</p>
      <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
      <DonutChart :slices="slices" :alt="summary" class="mx-auto @xl:mx-0">
        <span class="text-xs text-muted-foreground">{{ t('budgetReports.categories.spent') }}</span>
        <span class="text-base font-semibold tabular-nums"><Money :amount="total" :currency="currency" :decimals="0" /></span>
      </DonutChart>
      <ul class="grid min-w-0 gap-2" data-report-shares>
        <li v-for="(share, index) in shares" :key="share.key" class="flex min-w-0 items-center justify-between gap-3 text-sm" :data-share="share.key">
          <span class="flex min-w-0 items-center gap-2">
            <span class="size-2.5 shrink-0 rounded-full" :class="DONUT_TONES[index % DONUT_TONES.length].swatch" aria-hidden="true" />
            <span class="truncate">{{ name(share.key) }}</span>
          </span>
          <span class="shrink-0 font-medium tabular-nums">
            <Money :amount="share.value" :currency="currency" :decimals="0" /> · {{ formatPct(share.share, { decimals: 0 }) }}
          </span>
        </li>
      </ul>
    </Card>
  </SectionState>
</template>
