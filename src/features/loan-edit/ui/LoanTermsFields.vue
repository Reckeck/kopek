<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { ContactPicker } from '@/features/contact-select/@x/loan-edit'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { AmountInput } from '@/shared/ui/amount-input'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { loanKindChoices, type LoanTermsDraft, pledgeUpFront } from '../lib/loan-terms'
import LoanPledgeField from './LoanPledgeField.vue'

/**
 * What a loan is asked (accounts-rework W6), shared by «Кредит или ипотека» of «Новый счёт» and «Условия» of the loan's
 * page: «Что это», the rate, the payment a month and its day, the pledged property, whom it is owed to. A mortgage asks
 * its flat in the open; any other loan keeps the pledge with the creditor under «Дополнительно». The slot sits after
 * «Что это»: the create form's own fields (the name, the debt).
 */
const props = defineProps<{ id: string; currency: string; errors: { rate?: string; payment?: string } }>()
const draft = defineModel<LoanTermsDraft>({ required: true })
const { t } = useI18n()

const kinds = computed(() => loanKindChoices(draft.value.kind))
const upFront = computed(() => pledgeUpFront(draft.value.kind))
const currency = computed(() => props.currency.toUpperCase())
function pick(value: unknown) {
  if (typeof value === 'string' && value) draft.value.kind = value as LiabilityKind
}
</script>

<template>
  <div class="@container grid gap-3" data-loan-terms>
    <FormField :for="`${props.id}-kind`" :label="t('loanTerms.kind')">
      <ToggleGroup
        :id="`${props.id}-kind`"
        type="single"
        variant="outline"
        class="grid w-full"
        :style="{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }"
        :model-value="draft.kind"
        @update:model-value="pick"
      >
        <ToggleGroupItem
          v-for="kind in kinds"
          :key="kind"
          :value="kind"
          class="h-auto min-h-11 min-w-0 px-1 py-1.5 leading-tight whitespace-normal"
          :class="kinds.length > 4 ? 'text-xs' : 'text-sm'"
          :data-loan-kind="kind"
        >
          <span class="text-center">{{ t(`liabilityKind.${kind}`) }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </FormField>
    <slot />
    <FormField :for="`${props.id}-rate`" :label="t('liability.rate')" :error="props.errors.rate">
      <AmountInput :id="`${props.id}-rate`" v-model="draft.rate" :decimals="3" :calculator="false" data-loan-rate>
        <template #suffix>%</template>
      </AmountInput>
    </FormField>
    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <FormField :for="`${props.id}-payment`" :label="t('loanTerms.payment')" :hint="t('loanTerms.paymentHint')" :error="props.errors.payment">
        <MoneyInput
          :id="`${props.id}-payment`"
          v-model:amount="draft.payment"
          :currency="currency"
          :currencies="[currency]"
          fixed
          placeholder="0"
          :calculator="false"
          :invalid="Boolean(props.errors.payment)"
          :aria-label="t('loanTerms.payment')"
        />
      </FormField>
      <FormField :for="`${props.id}-day`" :label="t('liability.dueDay')">
        <DayOfMonthPicker :id="`${props.id}-day`" v-model="draft.dueDay" field :title="t('liability.dueDay')" />
      </FormField>
    </div>
    <LoanPledgeField v-if="upFront" :id="`${props.id}-pledge`" v-model="draft.securedBy" />
    <AdvancedFields :default-open="Boolean(draft.contactId || (!upFront && draft.securedBy))" data-loan-more>
      <div class="grid gap-3">
        <LoanPledgeField v-if="!upFront" :id="`${props.id}-pledge`" v-model="draft.securedBy" />
        <FormField :for="`${props.id}-contact`" :label="t('loanTerms.owedTo')" :hint="t('loanTerms.owedToHint')">
          <ContactPicker :id="`${props.id}-contact`" v-model="draft.contactId" />
        </FormField>
      </div>
    </AdvancedFields>
  </div>
</template>
