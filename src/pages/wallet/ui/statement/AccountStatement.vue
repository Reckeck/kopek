<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { TransactionsExportButton } from '@/features/report-export'
import { storeTxFilter } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'

import { statementDays } from '../../lib/statement'
import { useAccount } from '../../model/use-account'
import { useAccountStatement } from '../../model/use-account-statement'
import InOutCard from './InOutCard.vue'
import StatementChips from './StatementChips.vue'
import StatementDayCard from './StatementDayCard.vue'

/**
 * «Выписка» (boards 442759 phone, 1025876 desktop), the account page's `?view=statement` (Q49): the month and the kind as chips, the inflow and outflow of
 * the last six months, then the chosen month's operations by day and «Сохранить выписку», which opens the
 * export on the account's month. One reading column everywhere (Q26).
 */
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const { overview, months, reading } = useAccount(id)
const rows = computed(() => months.data.value ?? [])
const { month, kind, filter, txs } = useAccountStatement(id, rows)

const data = computed(() => overview.data.value)
const ids = computed(() => new Set([id.value, ...(data.value?.children ?? []).map((child) => child.store.id)]))
const fxPerUsd = computed(() => Number(data.value?.fx_per_usd) || 1)
/** Q72: an account in one currency of its own reads its months and days in it. */
const currency = computed(() => reading.value?.currency ?? data.value?.base_currency ?? '')
const days = computed(() => statementDays(txs.data.value?.items ?? [], ids.value, fxPerUsd.value, kind.value, reading.value ?? undefined))
/** Seven days at a time; a long month is not drawn whole. */
const DAYS_PAGE = 7
const shownCount = ref(DAYS_PAGE)
watch([month, kind], () => (shownCount.value = DAYS_PAGE))
const shown = computed(() => days.value.slice(0, shownCount.value))
const count = computed(() => days.value.reduce((sum, day) => sum + day.txs.length, 0))
const dayFilter = computed(() => storeTxFilter(id.value))
</script>

<template>
  <SectionState
    :loading="overview.isPending.value || months.isPending.value || txs.isPending.value"
    :error="overview.error.value ?? months.error.value ?? txs.error.value"
    skeleton="report"
    @retry="txs.refetch()"
  >
    <!-- One reading column (owner, 27.11; Q26): chips → in/out → the days → «Сохранить выписку». -->
    <div v-if="data" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-statement>
      <StatementChips v-model:month="month" v-model:kind="kind" :months="rows.map((row) => row.month)" />
      <InOutCard v-model:month="month" :months="rows" :currency="currency" :store-id="id" />
      <StatementDayCard v-for="day in shown" :key="day.date" :day="day" :store-id="id" :filter="dayFilter" :currency="currency" />
      <EmptyState v-if="!days.length" :title="t('accountScreen.statement.empty')" />
      <Button v-if="days.length > shownCount" variant="outline" class="bg-card" @click="shownCount += DAYS_PAGE">
        {{ t('accountScreen.statement.more_days') }}
      </Button>
      <div class="grid">
        <TransactionsExportButton report :label="t('accountScreen.statement.save')" :filter="filter" :count="count" />
      </div>
    </div>
  </SectionState>
</template>
