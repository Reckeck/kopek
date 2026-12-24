<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { CloseDepositDialog, ReturnToDepositDialog, useDepositClosePreview } from '@/features/deposit-close'
import { Money } from '@/entities/currency'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { useDepositReport } from '../../model/use-deposit'
import AccountCardHead from '../AccountCardHead.vue'
import DepositPds from './DepositPds.vue'
import RatesDialog from './RatesDialog.vue'

/**
 * Q69 «Проценты» of a savings account, deposit or ПДС (`get_deposit_report`): the rate now (its head opens the rates),
 * what it earned this month and year, what was booked, the next twelve months, the end of a term deposit with the sum
 * then, and the ПДС co-financing. With no rate yet it says what a rate gives and offers «Указать ставку».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const report = useDepositReport(toRef(() => props.store.id))
const data = computed(() => report.data.value ?? null)
const ratesOpen = ref(false)
/** T112 «Закрыть вклад»: a term deposit only; while a closing is open the card says the money is on its way. */
const closable = computed(() => props.store.sub_type === 'deposit')
const closePreview = useDepositClosePreview(toRef(() => props.store.id), closable)
const closingId = computed(() => closePreview.data.value?.closing_id ?? null)
const returnOpen = ref(false)
const closeOpen = ref(false)

/** The rate now opens its history; with none the body's «Указать ставку» does, so the head has no link. */
const head = computed(() => (data.value?.rate ? t('depositTerms.rateNow', { rate: data.value.rate }) : undefined))
const rows = computed(() => {
  const value = data.value
  if (!value) return []
  return [
    { key: 'accruedMonth', amount: value.accrued_month },
    { key: 'accruedYear', amount: value.accrued_year },
    { key: 'postedYear', amount: value.posted_year },
    { key: 'projectedYear', amount: value.projected_year },
    ...(value.matures_at ? [{ key: 'maturesAt', text: formatDate(value.matures_at) }] : []),
    ...(value.at_maturity ? [{ key: 'atMaturity', amount: value.at_maturity }] : []),
  ]
})
const LABELS: Record<string, string> = {
  accruedMonth: 'deposit.accruedMonth',
  accruedYear: 'deposit.accruedYear',
  postedYear: 'deposit.postedYear',
  projectedYear: 'deposit.projectedYear',
  maturesAt: 'depositTerms.maturesAt',
  atMaturity: 'depositTerms.atMaturity',
}
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="deposit" data-tour="account-deposit">
    <AccountCardHead :title="t('deposit.title')" :link="head" @link="ratesOpen = true" />
    <div class="px-4 pb-3">
      <Skeleton v-if="report.isPending.value" class="my-2 h-40 w-full" />
      <SectionState v-else-if="report.error.value" :error="report.error.value" compact @retry="report.refetch()" />
      <div v-else-if="data && !data.rate" class="grid gap-3 py-2">
        <p class="text-sm text-muted-foreground">{{ t('deposit.noTerms') }}</p>
        <Button variant="outline" class="w-fit" data-deposit-set-rate @click="ratesOpen = true">{{ t('deposit.setTerms') }}</Button>
      </div>
      <template v-else-if="data">
        <p v-if="data.rate_since" class="pb-1 text-xs text-muted-foreground" data-deposit-rate-since>
          {{ t('deposit.rateSince', { date: formatDate(data.rate_since) }) }}
        </p>
        <div v-for="row in rows" :key="row.key" :class="ROW" :data-deposit-row="row.key">
          <span class="text-muted-foreground">{{ t(LABELS[row.key]) }}</span>
          <Money v-if="row.amount !== undefined" :amount="row.amount" :currency="data.currency" class="font-medium" />
          <span v-else class="font-medium">{{ row.text }}</span>
        </div>
        <DepositPds v-if="data.pds" :pds="data.pds" :currency="data.currency" />
        <div v-if="closingId" class="flex items-center justify-between gap-3 pt-3">
          <p class="min-w-0 text-sm text-muted-foreground" data-deposit-closing>{{ t('depositClose.closing') }}</p>
          <Button variant="outline" class="shrink-0" data-deposit-return-open data-tour="deposit-return" @click="returnOpen = true">
            {{ t('depositReturn.action') }}
          </Button>
        </div>
        <Button
          v-else-if="closable"
          variant="outline"
          class="mt-3 w-fit"
          data-deposit-close-open
          data-tour="deposit-close"
          @click="closeOpen = true"
        >
          {{ t('depositClose.action') }}
        </Button>
      </template>
    </div>
    <RatesDialog v-model:open="ratesOpen" :store="props.store" />
    <ReturnToDepositDialog v-if="closingId" v-model:open="returnOpen" :expected-id="closingId" />
    <CloseDepositDialog v-if="closable" v-model:open="closeOpen" :store-id="props.store.id" :name="props.store.name" />
  </Card>
</template>
