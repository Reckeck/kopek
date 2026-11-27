<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { PeopleData } from '../model/use-people'
import DebtRow from './DebtRow.vue'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Балансы» (boards 847604, 848546): everyone with a debt either way, «Контакты ›» to the whole list. On a phone a
 * row opens the person; on a desktop (`select`) it picks them for the panel beside it.
 */
const props = defineProps<{ people: PeopleData; select?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="people-balances" data-people-card="balances">
    <PeopleCardHeader :title="t('peopleScreen.balances')" :link="t('peopleScreen.contacts')" :to="{ name: 'contacts-list' }" />
    <SectionState
      compact
      :loading="props.people.pending.value"
      :error="props.people.error.value"
      :empty="!props.people.rows.value.length"
      :empty-title="t('peopleScreen.noDebts')"
      :rows="4"
      @retry="props.people.refetch()"
    >
      <div class="divide-y divide-border">
        <DebtRow
          v-for="row in props.people.rows.value"
          :key="row.id"
          :row="row"
          :currency="props.people.currency.value"
          :select="props.select"
          @select="emit('select', $event)"
        />
      </div>
    </SectionState>
  </Card>
</template>
