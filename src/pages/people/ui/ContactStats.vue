<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { ContactDebt } from '../model/use-contact-debt'
import { useContactIncomes } from '../model/use-contact-incomes'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «За всё время» (boards 858478, 1013767): how often and how much I lent, and how long a loan takes to come back.
 * The board's third line, «Делили расходов 23 · 31 400 ₽», needs the shared purchases per person, which no command gives.
 * «Доходы от …» (Q76) leads when the contact paid incomes (an employer's salary); the loan lines show when there are loans.
 */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
const paid = useContactIncomes(props.debt.id)
const incomes = paid.incomes
const loans = () => props.debt.moves.value.length > 0
</script>

<template>
  <Card flush class="overflow-hidden" data-contact-stats>
    <PeopleCardHeader :title="t('peopleScreen.allTime')" />
    <SectionState
      :loading="props.debt.debts.isPending.value || paid.query.isPending.value"
      :error="props.debt.debts.error.value"
      :empty="!loans() && !incomes.count"
      :empty-title="t('peopleScreen.noLoans')"
      compact
      :rows="2"
      @retry="props.debt.debts.refetch()"
    >
      <ul class="px-4 pb-3">
        <li v-if="incomes.count" class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0" data-contact-stat="incomes">
          <span class="min-w-0 truncate text-muted-foreground">{{ t('salaryEmployer.incomes', { name: props.debt.contact.value?.name ?? '' }) }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            {{ t('peopleScreen.times', { count: incomes.count }, incomes.count) }}
            <template v-if="incomes.amount && incomes.currency"> · <Money :amount="incomes.amount" :currency="incomes.currency" :decimals="0" flow="income" /></template>
          </span>
        </li>
        <li v-if="loans()" class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0" data-contact-stat="lent">
          <span class="min-w-0 text-muted-foreground">{{ t('peopleScreen.lent') }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            {{ t('peopleScreen.times', { count: props.debt.stats.value.lentCount }, props.debt.stats.value.lentCount) }} ·
            <Money :amount="props.debt.stats.value.lentSum" :currency="props.debt.currency.value" :decimals="0" />
          </span>
        </li>
        <li v-if="loans()" class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0" data-contact-stat="return">
          <span class="min-w-0 text-muted-foreground">{{ t('peopleScreen.returnsIn') }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            <template v-if="props.debt.stats.value.returnDays !== null">
              {{ t('peopleScreen.days', { count: props.debt.stats.value.returnDays }, props.debt.stats.value.returnDays) }}
            </template>
            <template v-else>—</template>
          </span>
        </li>
      </ul>
    </SectionState>
  </Card>
</template>
