<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { CAPITALIZATIONS, InterestDayRow, depositTermsOf, rateOn, topupClosed, topupClosedSince, topupModeOf, topupUntil } from '@/entities/store'
import { formatDate } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { InfoRow } from '@/shared/ui/info-row'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useDepositTermsSave } from '../../model/use-deposit'
import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'
import InterestLastRow from './InterestLastRow.vue'
import PdsDialog from './PdsDialog.vue'
import RatesDialog from './RatesDialog.vue'
import TermDialog from './TermDialog.vue'

/**
 * Q69 «Условия» among the account's settings (a savings account, deposit or ПДС): the rate with its history,
 * the capitalization and the auto-accrual with its payout day (Q110) and the last booked interest (saved at
 * once), a deposit's term and top-up window (Q99), the ПДС co-financing; rows open their dialogs.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const save = useDepositTermsSave()

const terms = computed(() => depositTermsOf(props.store))
const ratesOpen = ref(false)
const termOpen = ref(false)
const pdsOpen = ref(false)

const rateText = computed(() => {
  const now = rateOn(terms.value.rates, localDate(new Date())) ?? terms.value.rates.at(-1)
  return now ? t('depositTerms.rateFrom', { rate: now.rate, date: formatDate(now.from) }) : t('accountSettings.none')
})
const termText = computed(() => {
  const { opened_at: opened, term_months: months } = terms.value
  if (!months) return t('accountSettings.none')
  return opened ? t('depositTerms.termFrom', { months, date: formatDate(opened) }) : t('depositTerms.months', { months })
})
const topupText = computed(() => {
  const until = topupUntil(terms.value)
  if (topupModeOf(terms.value.topup_months) === 'none') return t('depositTopup.none')
  if (!until) return t('depositTopup.mode.any')
  if (topupClosed(terms.value, localDate(new Date())))
    return t('depositTopup.closedSince', { date: formatDate(topupClosedSince(terms.value)) })
  return t('depositTopup.until', { date: formatDate(until) })
})
const pdsText = computed(() => {
  const pds = terms.value.pds
  return pds ? t('depositTerms.pdsFrom', { date: formatDate(pds.first_contribution_at) }) : t('accountSettings.none')
})
const capitalizations = computed(() => CAPITALIZATIONS.map((value) => ({ value, label: t(`deposit.cap.${value}`) })))

function change(patch: Partial<DepositTerms>) {
  save.mutate({ input: { store_id: props.store.id, terms: { ...terms.value, ...patch } }, before: props.store.deposit ?? null })
}
const capitalization = computed({
  get: () => terms.value.capitalization,
  set: (value: string) => change({ capitalization: value as Capitalization }),
})
const autoAccrue = computed({
  get: () => terms.value.auto_accrue,
  set: (on: boolean) => change({ auto_accrue: on }),
})
const partialWithdrawal = computed({
  get: () => Boolean(terms.value.partial_withdrawal),
  set: (on: boolean) => change({ partial_withdrawal: on }),
})
const interestDay = computed({
  get: () => terms.value.interest_day ?? null,
  set: (day: InterestDay | null) => change({ interest_day: day ?? undefined }),
})
</script>

<template>
  <SettingsCard :title="t('depositTerms.title')" data-account-terms data-tour="account-settings-terms">
    <SettingsRow :label="t('deposit.rate')" :value="rateText" data-terms-rate @click="ratesOpen = true" />
    <InfoRow :label="t('deposit.capitalization')" :info="t('depositInfo.capitalization')">
      <OptionPicker
        v-model="capitalization"
        variant="row"
        label=""
        :title="t('deposit.capitalization')"
        :options="capitalizations"
        :disabled="save.isPending.value"
        data-terms-capitalization
      />
    </InfoRow>
    <SettingsRow
      v-if="props.store.sub_type === 'deposit'"
      :label="t('depositTerms.term')"
      :value="termText"
      data-terms-term
      @click="termOpen = true"
    />
    <SettingsRow
      v-if="props.store.sub_type === 'deposit'"
      :label="t('depositTopup.label')"
      :value="topupText"
      data-terms-topup
      @click="termOpen = true"
    />
    <SwitchRow
      v-if="props.store.sub_type === 'deposit'"
      id="deposit-partial-withdrawal"
      v-model="partialWithdrawal"
      plain
      label-class="text-base font-medium"
      class="py-3"
      :label="t('depositTerms.partialWithdrawal')"
      :hint="t('depositTerms.partialWithdrawalHint')"
      :disabled="save.isPending.value"
      data-terms-partial
      data-tour="account-partial-withdrawal"
    />
    <SettingsRow v-if="props.store.sub_type === 'pds'" :label="t('deposit.pds.title')" :value="pdsText" data-terms-pds @click="pdsOpen = true" />
    <SwitchRow
      id="deposit-auto-accrue"
      v-model="autoAccrue"
      plain
      label-class="text-base font-medium"
      class="py-3"
      :label="t('depositTerms.autoAccrue')"
      :hint="t('depositTerms.autoAccrueHint')"
      :info="t('depositInfo.autoAccrue')"
      :disabled="save.isPending.value"
    />
    <InterestDayRow
      v-if="terms.auto_accrue"
      id="deposit-interest-day"
      v-model="interestDay"
      :opening="props.store.sub_type === 'deposit'"
      :disabled="save.isPending.value"
      data-tour="account-interest-day"
    />
    <InterestLastRow :store="props.store" />
    <RatesDialog v-model:open="ratesOpen" :store="props.store" />
    <TermDialog v-if="props.store.sub_type === 'deposit'" v-model:open="termOpen" :store="props.store" />
    <PdsDialog v-if="props.store.sub_type === 'pds'" v-model:open="pdsOpen" :store="props.store" />
  </SettingsCard>
</template>
