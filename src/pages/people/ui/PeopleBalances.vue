<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatDayMonthShort } from '@/shared/lib/format'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { type DebtRow as DebtRowData, debtSide } from '../lib/people-balances'
import type { PeopleDebtsData } from '../model/use-people-debts'
import DebtRow from './DebtRow.vue'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Балансы» (boards 847604, 848546; compact rows, owner 27.11 Q34): everyone with a debt either way, «Контакты ›» to the
 * whole list. A row reads which way the debt goes, how many debt operations and since when («вам должны · 3 операции
 * · с 12 окт»). On a phone a row opens the person; on a desktop (`select`) it opens them in the panel (`picked`).
 * Nobody with a debt: the first step is «Разделить расход».
 */
const props = defineProps<{ debts: PeopleDebtsData; select?: boolean; picked?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const people = props.debts.people

const day = (value: string) => formatDayMonthShort(value.length > 10 ? value : `${value}T12:00:00`)

function line(row: DebtRowData): string {
  const facts = props.debts.facts.value.get(row.id)
  const parts = [t(`peopleScreen.side.${debtSide(row.net)}`)]
  if (facts) parts.push(t('peopleScreen.ops', { count: facts.count }, facts.count))
  if (facts?.since) parts.push(t('peopleScreen.since', { date: day(facts.since) }))
  if (row.net < 0 && row.due) parts.push(t('peopleScreen.until', { date: day(row.due) }))
  else if (!facts && row.note) parts.push(row.note)
  return parts.join(' · ')
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="people-balances" data-people-card="balances">
    <PeopleCardHeader :title="t('peopleScreen.balances')" :link="t('peopleScreen.contacts')" :to="{ name: 'contacts', query: { view: 'contacts' } }" />
    <SectionState
      compact
      :loading="people.pending.value"
      :error="people.error.value"
      :empty="!people.rows.value.length"
      :empty-title="t('peopleScreen.noDebts')"
      :empty-description="t('peopleScreen.noDebtsHint')"
      :rows="4"
      @retry="people.refetch()"
    >
      <template #empty>
        <Button variant="outline" data-people-balances-first @click="openQuickAdd({ kind: 'payment' })">{{ t('peopleScreen.split') }}</Button>
      </template>
      <div class="divide-y divide-border">
        <DebtRow
          v-for="row in people.rows.value"
          :key="row.id"
          :row="row"
          :line="line(row)"
          :currency="people.currency.value"
          :select="props.select"
          :picked="props.picked === row.id"
          compact
          @select="emit('select', $event)"
        />
      </div>
    </SectionState>
  </Card>
</template>
