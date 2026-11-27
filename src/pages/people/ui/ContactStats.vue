<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { ContactDebt } from '../model/use-contact-debt'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «За всё время» (boards 858478, 1013767): how often and how much I lent, and how long a loan takes to come back.
 * The board's third line, «Делили расходов 23 · 31 400 ₽», needs the shared purchases per person, which no command gives.
 */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-contact-stats>
    <PeopleCardHeader :title="t('peopleScreen.allTime')" />
    <SectionState
      :loading="props.debt.debts.isPending.value"
      :error="props.debt.debts.error.value"
      :empty="!props.debt.moves.value.length"
      :empty-title="t('peopleScreen.noLoans')"
      compact
      :rows="2"
      @retry="props.debt.debts.refetch()"
    >
      <ul class="px-4 pb-3">
        <li class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0" data-contact-stat="lent">
          <span class="min-w-0 text-muted-foreground">{{ t('peopleScreen.lent') }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            {{ t('peopleScreen.times', { count: props.debt.stats.value.lentCount }, props.debt.stats.value.lentCount) }} ·
            <Money :amount="props.debt.stats.value.lentSum" :currency="props.debt.currency.value" :decimals="0" />
          </span>
        </li>
        <li class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0" data-contact-stat="return">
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
