<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { DebtRow as DebtRowData } from '../lib/people-balances'
import type { PeopleDebtsData } from '../model/use-people-debts'
import DebtRow from './DebtRow.vue'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Кто дольше всех» (boards 858694, 1013997): the open debts, the oldest first. What they owe me reads what it is for
 * and how many days it stands; what I owe reads its due date. Compact rows (owner 27.11, Q34); on a desktop a row
 * opens the person in the page's panel (`select`, `picked`), on a phone their page.
 */
const props = defineProps<{ debts: PeopleDebtsData; picked?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const isPhone = useIsPhone()

function line(row: DebtRowData, days: number | null) {
  if (row.net < 0) {
    const due = row.due ? t('peopleScreen.debts.due', { date: formatDayMonth(`${row.due}T12:00:00`) }) : ''
    return [t('peopleScreen.side.iOwe'), due].filter(Boolean).join(' · ')
  }
  const age = days === null ? '' : t('peopleScreen.days', { count: days }, days)
  return [row.note || t('peopleScreen.side.owesMe'), age].filter(Boolean).join(' · ')
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="debts-longest" data-debts-longest>
    <PeopleCardHeader :title="t('peopleScreen.debts.longest')" />
    <SectionState
      compact
      :loading="props.debts.people.pending.value"
      :error="props.debts.people.error.value"
      :empty="!props.debts.longest.value.length"
      :empty-title="t('peopleScreen.noDebts')"
      :rows="3"
      @retry="props.debts.people.refetch()"
    >
      <div class="divide-y divide-border">
        <DebtRow
          v-for="{ row, days } in props.debts.longest.value"
          :key="row.id"
          :row="row"
          :line="line(row, days)"
          :currency="props.debts.people.currency.value"
          :select="!isPhone"
          :picked="props.picked === row.id"
          compact
          @select="emit('select', $event)"
        />
      </div>
    </SectionState>
  </Card>
</template>
