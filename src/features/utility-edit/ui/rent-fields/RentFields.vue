<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { MoneyInput } from '@/entities/currency'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { OptionPicker } from '@/shared/ui/option-picker'
import { call } from '@/shared/api/ipc'
import { useContacts } from '@/shared/api/queries'

import { automationLabel } from '../../model/automation-label'
import { useUtilityForm } from '../../model/use-utility-form'
import { ItemRow, MONEY_ROW } from '../item-row'

/**
 * The rows of a fixed item and of the rent (board 482971, the «Фиксированная» / «Аренда» sides): the month's sum;
 * the rent adds the deposit, the day it is due and the automation that pays it — then the bill leaves it out.
 */
const { t } = useI18n()
const { kind, amount, deposit, dueDay, automationId, currency, nodes, form } = useUtilityForm()
const rent = computed(() => kind.value === 'housing')

const automations = useQuery({ queryKey: ['automations'], queryFn: () => call<Automation[]>('list_automations'), enabled: rent })
const contacts = useContacts(rent)
const storeName = (id: string) => nodes.value.find((node) => node.store.id === id)?.store.name
const contactName = (id: string) => contacts.data.value?.find((contact) => contact.id === id)?.name
const options = computed(() =>
  (automations.data.value ?? [])
    .filter((entry) => entry.active || entry.id === automationId.value)
    .map((entry) => ({ id: entry.id, label: automationLabel(entry, t, storeName, contactName) })),
)
const pickerOptions = computed(() => [
  { value: '', label: t('utilities.noAutomation') },
  ...options.value.map((entry) => ({ value: entry.id, label: entry.label })),
])
/** The picker holds a number, the form a string (as typed before Q92). */
const day = computed({ get: () => Number(dueDay.value) || null, set: (next: number | null) => (dueDay.value = next ? String(next) : '') })
</script>

<template>
  <ItemRow for="utility-amount" :label="rent ? t('utilities.rent') : t('utilityEdit.monthly')" required :error="form.error('amount')">
    <!-- The item's currency is picked in its sum (Q105); the deposit is in the same one. -->
    <MoneyInput id="utility-amount" v-model:amount="amount" v-model:currency="currency" placeholder="0" :kinds="['fiat', 'crypto']" :class="MONEY_ROW" />
  </ItemRow>
  <template v-if="rent">
    <ItemRow for="utility-deposit" :label="t('utilities.deposit')" :error="form.error('deposit')" :info="t('utilityEdit.info.deposit')">
      <MoneyInput id="utility-deposit" v-model:amount="deposit" :currency="currency" fixed :class="MONEY_ROW" />
    </ItemRow>
    <ItemRow for="utility-due" :label="t('utilities.dueDay')" required :error="form.error('dueDay')">
      <DayOfMonthPicker id="utility-due" v-model="day" :title="t('utilities.dueDay')" :invalid="Boolean(form.error('dueDay'))" />
    </ItemRow>
    <ItemRow for="utility-automation" :label="t('utilityEdit.automation')" :info="t('utilityEdit.info.automation')">
      <OptionPicker id="utility-automation" v-model="automationId" :title="t('utilityEdit.automation')" :options="pickerOptions" class="h-9 w-48" />
    </ItemRow>
    <slot name="extra" />
  </template>
</template>
