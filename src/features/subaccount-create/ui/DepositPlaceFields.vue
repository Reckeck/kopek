<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { DepositCloseRow } from '@/entities/store'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { AmountInput } from '@/shared/ui/amount-input'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { DEPOSIT_KINDS, type DepositKind, type DepositPlaceDraft } from '../lib/deposit-place'
import BankField from './BankField.vue'
import TermsSection from './TermsSection.vue'

/**
 * What a deposit under a bank is asked (owner 07.12), shared by «Вклад или накопительный» and «Перенести в банк»:
 * «Что это», the bank, the rate, a вклад's opening and closing day; the rest of its terms folded under «Дополнительно»
 * (the same `TermsSection` as «Новый субсчёт»). The slot sits between the bank and the rate: the form's own fields.
 */
const props = defineProps<{ banks: StoreTreeNode[]; errors: { bank?: string; rate?: string; months?: string; topup?: string }; id: string }>()
const place = defineModel<DepositPlaceDraft>({ required: true })
const { t } = useI18n()

function pick(value: unknown) {
  if (typeof value === 'string' && value) place.value.subType = value as DepositKind
}
</script>

<template>
  <div class="grid gap-3" data-deposit-place>
    <FormField :for="`${props.id}-kind`" :label="t('depositPlace.kind')">
      <ToggleGroup :id="`${props.id}-kind`" type="single" variant="outline" class="grid w-full grid-cols-3" :model-value="place.subType" @update:model-value="pick">
        <ToggleGroupItem
          v-for="kind in DEPOSIT_KINDS"
          :key="kind"
          :value="kind"
          class="h-auto min-h-11 min-w-0 px-2 py-1.5 text-sm leading-tight whitespace-normal"
          :data-deposit-kind="kind"
        >
          <span class="text-center">{{ t(`depositPlace.kinds.${kind}`) }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </FormField>
    <BankField :id="`${props.id}-bank`" v-model="place.bank" :banks="props.banks" :error="props.errors.bank" />
    <slot />
    <FormField :for="`${props.id}-rate`" :label="t('deposit.rates')" :info="t('depositInfo.rate')" :error="props.errors.rate" :hint="t('depositTerms.createHint')">
      <AmountInput :id="`${props.id}-rate`" v-model="place.terms.rate" :decimals="3" :calculator="false" data-deposit-rate>
        <template #suffix>%</template>
      </AmountInput>
    </FormField>
    <div v-if="place.subType === 'deposit'" class="grid" data-deposit-term>
      <DateTimePicker v-model="place.terms.openedAt" :row-label="t('deposit.openedAt')" class="min-h-13 border-b border-border text-body" required />
      <DepositCloseRow :id="`${props.id}-closes`" v-model="place.terms.months" :opened-at="place.terms.openedAt" :invalid="Boolean(props.errors.months)" />
      <p v-if="props.errors.months" class="pt-1 text-xs text-destructive" role="alert">{{ props.errors.months }}</p>
    </div>
    <AdvancedFields :default-open="Boolean(props.errors.topup)">
      <TermsSection v-model="place.terms" rare :sub-type="place.subType" :errors="props.errors" />
    </AdvancedFields>
  </div>
</template>
