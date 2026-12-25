<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarRange } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { periodLabel } from '@/entities/operation-period'
import { formatDate, formatMonthKey } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { txMeta, txPrincipalLegs } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'

import { hasPeriodSection } from '../lib/tx-period'
import TxPeriodChange from './TxPeriodChange.vue'

/**
 * The period of an income or an expense in its card (spec redesign-b, Operation detail; B3, B6): «Дата денег» and
 * «Период» as two lines when it has a period, the spread as a schedule — each month with its share — and «Изменить
 * период», which shows what each month gets before and after and writes it.
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()
const meta = computed(() => txMeta(props.tx))
const moneyDate = computed(() => localDate(new Date(meta.value.timestamp)))
const period = computed(() => meta.value.period ?? null)
const label = computed(() => (period.value ? periodLabel(period.value, t, moneyDate.value) : ''))
const currency = computed(() => txPrincipalLegs(props.tx)[0]?.asset.symbol ?? '')
const shares = computed(() => meta.value.spread?.shares ?? [])
const monthName = (month: string) => formatMonthKey(month, { month: 'short', year: 'numeric' }).replace(/\s*г\.$/, '')
const open = ref(false)
</script>

<template>
  <section v-if="hasPeriodSection(props.tx)" class="grid gap-2" data-tx-card-period>
    <dl v-if="period" class="grid text-sm">
      <div class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5">
        <dt class="text-muted-foreground">{{ t('txPeriod.moneyDate') }}</dt>
        <dd class="font-medium" data-tx-card-money-date>{{ formatDate(meta.timestamp) }}</dd>
      </div>
      <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
        <dt class="text-muted-foreground">{{ t('txPeriod.period') }}</dt>
        <dd class="font-medium" data-tx-card-period-label>{{ label }}</dd>
      </div>
    </dl>
    <div v-if="shares.length" class="grid gap-1" data-tx-card-spread>
      <h3 class="text-xs font-medium text-muted-foreground">
        {{ t('txPeriod.schedule', { mode: t(`spread.mode.${meta.spread?.mode}`), count: shares.length }) }}
      </h3>
      <ul class="grid text-sm">
        <li
          v-for="share in shares"
          :key="share.month"
          class="flex items-center justify-between gap-3 border-b border-border py-1.5 last:border-b-0"
          data-tx-card-spread-month
        >
          <span class="text-muted-foreground">{{ monthName(share.month) }}</span>
          <Money class="tabular-nums" :amount="share.amount" :currency="currency" :decimals="Number.isInteger(Number(share.amount)) ? 0 : undefined" :convert="false" />
        </li>
      </ul>
    </div>
    <Button variant="outline" class="w-fit max-w-full justify-self-start gap-2" data-tx-card-period-change data-tour="tx-card-period" @click="open = true">
      <CalendarRange class="size-4" aria-hidden="true" />{{ t('txPeriod.change') }}
    </Button>
    <TxPeriodChange v-model:open="open" :tx="props.tx" />
  </section>
</template>
