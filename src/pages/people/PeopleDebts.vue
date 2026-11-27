<script setup lang="ts">
import { useIsPhone } from '@/shared/lib/phone'

import { usePeopleDebts } from './model/use-people-debts'
import DebtsLongest from './ui/DebtsLongest.vue'
import DebtsMonths from './ui/DebtsMonths.vue'
import PeopleTotals from './ui/PeopleTotals.vue'

/**
 * «Долги» (phone 858694, desktop 1013997), from the totals of «Люди»: the two totals, both sides month by month and
 * who has owed longest. The desktop puts the list beside the totals and the chart.
 */
const isPhone = useIsPhone()
const debts = usePeopleDebts()
const people = debts.people
</script>

<template>
  <div :class="isPhone ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 items-start gap-6'" data-people-debts>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <div class="grid grid-cols-2 gap-3">
        <PeopleTotals :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" />
      </div>
      <DebtsMonths :debts="debts" />
    </div>
    <DebtsLongest :debts="debts" />
  </div>
</template>
