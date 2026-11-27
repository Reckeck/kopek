<script setup lang="ts">
import { computed } from 'vue'

import { PageColumn } from '@/shared/ui/page-container'

import { usePeopleDebts } from './model/use-people-debts'
import { usePersonPanel } from './model/use-person-panel'
import DebtsLongest from './ui/DebtsLongest.vue'
import DebtsMonths from './ui/DebtsMonths.vue'
import PeoplePanel from './ui/PeoplePanel.vue'
import PeopleSummary from './ui/PeopleSummary.vue'

/**
 * «Долги» (phone 858694, desktop 1013997), from the summary of «Люди», one column (owner 27.11, Q26/Q34): the summary
 * line, who has owed longest, both sides month by month. A desktop opens a person in the panel beside the column on a
 * click (`?contact=`); a phone opens the person's page.
 */
const debts = usePeopleDebts()
const people = debts.people
const panel = usePersonPanel(computed(() => debts.longest.value.map((entry) => entry.row.id)))
</script>

<template>
  <PageColumn data-people-debts>
    <PeopleSummary :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" />
    <DebtsLongest :debts="debts" :picked="panel.picked.value" @select="panel.select" />
    <DebtsMonths :debts="debts" />
    <template #panel>
      <PeoplePanel v-if="panel.picked.value" :key="panel.picked.value" :contact-id="panel.picked.value" @close="panel.clear" />
    </template>
  </PageColumn>
</template>
