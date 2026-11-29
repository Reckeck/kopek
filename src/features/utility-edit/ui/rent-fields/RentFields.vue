<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { AmountInput } from '@/shared/ui/amount-input'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { OptionPicker } from '@/shared/ui/option-picker'
import { call } from '@/shared/api/ipc'
import { useContacts } from '@/shared/api/queries'
import { currencySymbol } from '@/shared/lib/format'

import { automationLabel } from '../../model/automation-label'
import { useUtilityForm } from '../../model/use-utility-form'
import { ItemRow } from '../item-row'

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
const AMOUNT = ['w-36 border-transparent shadow-none hover:border-input', '[&_input]:text-right']
</script>

<template>
  <ItemRow for="utility-amount" :label="rent ? t('utilities.rent') : t('utilityEdit.monthly')" required :error="form.error('amount')">
    <AmountInput id="utility-amount" v-model="amount" placeholder="0" :class="AMOUNT">
      <template #suffix><span class="pe-2 text-sm">{{ currencySymbol(currency) }}</span></template>
    </AmountInput>
  </ItemRow>
  <template v-if="rent">
    <ItemRow for="utility-deposit" :label="t('utilities.deposit')" :error="form.error('deposit')" :info="t('utilityEdit.info.deposit')">
      <AmountInput id="utility-deposit" v-model="deposit" :class="AMOUNT">
        <template #suffix><span class="pe-2 text-sm">{{ currencySymbol(currency) }}</span></template>
      </AmountInput>
    </ItemRow>
    <ItemRow for="utility-due" :label="t('utilities.dueDay')" required :error="form.error('dueDay')">
      <DayOfMonthPicker id="utility-due" v-model="day" :title="t('utilities.dueDay')" :invalid="Boolean(form.error('dueDay'))" />
    </ItemRow>
    <ItemRow for="utility-automation" :label="t('utilityEdit.automation')" :info="t('utilityEdit.info.automation')">
      <OptionPicker id="utility-automation" v-model="automationId" :title="t('utilityEdit.automation')" :options="pickerOptions" class="h-9 w-48" />
    </ItemRow>
  </template>
</template>
