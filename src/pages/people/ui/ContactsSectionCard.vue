<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'
import type { UiAction } from '@/shared/ui/context-menu'

import type { ContactSection } from '../lib/contact-sections'
import { contactLine } from '../lib/contact-line'
import { debtSide } from '../lib/people-balances'
import ContactsGroupHeader from './ContactsGroupHeader.vue'
import DebtRow from './DebtRow.vue'

/**
 * One group of «Контакты» on a phone «по группам» (owner 27.11, Q31): a card whose head «Семья · 2 · долг +53 $»
 * sticks while its contacts scroll by and folds the group; «⋯» (or a long press) holds the group's actions.
 */
const props = defineProps<{ section: ContactSection; currency: string; collapsed: boolean; actions: UiAction[] }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
function line(row: ContactSection['rows'][number]) {
  const base = contactLine(row, t, false)
  return row.receivable || row.payable ? `${base} · ${t(`peopleScreen.side.${debtSide(row.net)}`)}` : base
}
</script>

<template>
  <!-- `overflow-clip`: rounded corners without a scroll box, so the head sticks to the page. -->
  <Card flush class="min-w-0 overflow-clip" :data-contacts-section="props.section.group">
    <div class="sticky top-0 z-sticky">
      <ContactsGroupHeader :section="props.section" :currency="props.currency" :collapsed="props.collapsed" :actions="props.actions" @toggle="emit('toggle')" />
    </div>
    <div v-if="!props.collapsed" class="divide-y divide-border border-t border-border">
      <DebtRow v-for="row in props.section.rows" :key="row.id" :row="row" :line="line(row)" :currency="props.currency" no-chevron />
    </div>
  </Card>
</template>
