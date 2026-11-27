<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'

import type { ContactListRow } from '../lib/contacts-list'
import { debtSide } from '../lib/people-balances'
import DebtRow from './DebtRow.vue'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * One card of «Контакты» (board 848766): «Люди», or «Компании и ИП» with the exchangers below them. A row reads the
 * group (or the kind) and, with a debt, which way it goes; it opens the person.
 */
const props = defineProps<{ title: string; rows: ContactListRow[]; currency: string; select?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()

function line(row: ContactListRow) {
  const label = row.group || t(`contactKind.${row.kind}`)
  return row.receivable || row.payable ? `${label} · ${t(`peopleScreen.side.${debtSide(row.net)}`)}` : label
}
</script>

<template>
  <Card v-if="props.rows.length" flush class="overflow-hidden" :data-contacts-group="props.title">
    <PeopleCardHeader :title="props.title" />
    <div class="divide-y divide-border">
      <DebtRow
        v-for="row in props.rows"
        :key="row.id"
        :row="row"
        :line="line(row)"
        :currency="props.currency"
        :select="props.select"
        @select="emit('select', $event)"
      />
    </div>
  </Card>
</template>
