<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { CAPITALIZATIONS, DepositCloseRow, DepositTopupRow, INCOME_BRACKETS, InterestDayRow } from '@/entities/store'
import { AmountInput } from '@/shared/ui/amount-input'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { InfoRow } from '@/shared/ui/info-row'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { SubAccountTermsDraft } from '../lib/sub-account'

/**
 * Q69 «Условия» of «Новый субсчёт» for a savings account, deposit or ПДС: the rate, capitalization, a deposit's opening
 * and the day it closes (Q95, a calendar; the core keeps whole months), a ПДС's first contribution and income, the
 * auto-accrual, a deposit's top-up window (Q99). All may wait: the account's page edits them too. The non-obvious rows carry an ⓘ (owner, 29.11).
 */
/** `rare`: only what a short form folds away — the rate, the opening and the closing day are asked above it (owner 07.12). */
const props = defineProps<{ subType: SubType; errors: { rate?: string; months?: string; topup?: string }; rare?: boolean }>()
const terms = defineModel<SubAccountTermsDraft>({ required: true })
const { t } = useI18n()

const capitalizations = computed(() => CAPITALIZATIONS.map((value) => ({ value, label: t(`deposit.cap.${value}`) })))
const brackets = computed(() => INCOME_BRACKETS.map((value) => ({ value, label: t(`deposit.pds.brackets.${value}`) })))
const capitalization = computed({
  get: () => terms.value.capitalization,
  set: (value: string) => (terms.value.capitalization = value as Capitalization),
})
const bracket = computed({
  get: () => terms.value.bracket,
  set: (value: string) => (terms.value.bracket = value as IncomeBracket),
})
const termMonths = computed(() => (Number.isInteger(Number(terms.value.months)) && Number(terms.value.months) > 0 ? Number(terms.value.months) : null))
const ROW = 'min-h-13 border-b border-border text-body'
</script>

<template>
  <section class="grid gap-3" data-new-sub-account-terms>
    <h3 v-if="!props.rare" class="pt-1 text-sm font-medium">{{ t('depositTerms.title') }}</h3>
    <FormField
      v-if="!props.rare"
      for="new-sub-account-rate"
      :label="t('deposit.rates')"
      :info="t('depositInfo.rate')"
      :error="props.errors.rate"
      :hint="t('depositTerms.createHint')"
    >
      <AmountInput id="new-sub-account-rate" v-model="terms.rate" :decimals="3" :calculator="false">
        <template #suffix>%</template>
      </AmountInput>
    </FormField>
    <div class="grid">
      <InfoRow :label="t('deposit.capitalization')" :info="t('depositInfo.capitalization')">
        <OptionPicker v-model="capitalization" variant="row" label="" :title="t('deposit.capitalization')" :options="capitalizations" />
      </InfoRow>
      <template v-if="props.subType === 'deposit'">
        <template v-if="!props.rare">
          <DateTimePicker v-model="terms.openedAt" :row-label="t('deposit.openedAt')" :class="ROW" required />
          <DepositCloseRow id="new-sub-account-closes" v-model="terms.months" :opened-at="terms.openedAt" :invalid="Boolean(props.errors.months)" />
          <p v-if="props.errors.months" class="pt-1 text-xs text-destructive" role="alert">{{ props.errors.months }}</p>
        </template>
        <DepositTopupRow
          id="new-sub-account-topup-until"
          v-model="terms.topupMonths"
          :opened-at="terms.openedAt"
          :term-months="termMonths"
          :error="props.errors.topup"
        />
      </template>
      <template v-if="props.subType === 'pds'">
        <DateTimePicker v-model="terms.pdsFirst" :row-label="t('deposit.pds.firstContribution')" required />
        <OptionPicker v-model="bracket" variant="row" :class="ROW" :label="t('deposit.pds.bracket')" :title="t('deposit.pds.bracket')" :options="brackets" />
      </template>
    </div>
    <SwitchRow
      id="new-sub-account-auto-accrue"
      v-model="terms.autoAccrue"
      plain
      :label="t('depositTerms.autoAccrue')"
      :hint="t('depositTerms.autoAccrueHint')"
      :info="t('depositInfo.autoAccrue')"
    />
    <InterestDayRow
      v-if="terms.autoAccrue"
      id="new-sub-account-interest-day"
      v-model="terms.interestDay"
      :opening="props.subType === 'deposit'"
    />
  </section>
</template>
