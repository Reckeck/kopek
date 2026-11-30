<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, Percent } from 'lucide-vue-next'

import { Money } from '@/entities/currency'

import { quarterOf, reserveOf } from '../../lib/quick-business'
import type { QuickFormState } from '../../lib/quick-form'
import { useQuickBusiness } from '../../model/use-quick-business'

/**
 * The business line under the amount (boards «Quick add — business income», «withdrawal to personal»): an activity
 * income on a business account names its quarter and the reserve it sets aside; a transfer from a business account to
 * a personal one is «Вывод на личные», not an expense.
 */
const props = defineProps<{ form: QuickFormState }>()
const { t } = useI18n()
const business = useQuickBusiness(toRef(props, 'form'))
const ROMAN = ['I', 'II', 'III', 'IV']
const income = computed(
  () =>
    business.on.value &&
    props.form.kind === 'topup' &&
    business.accountBusiness.value &&
    (props.form.tax?.income_kind ?? 'activity') === 'activity',
)
const reserve = computed(() => reserveOf(props.form.amount, business.reserve.value))
const quarter = computed(() => ROMAN[quarterOf(props.form.timestamp) - 1])
</script>

<template>
  <p v-if="income" class="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground" data-quick-business-note="income">
    <Percent class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <span>
      {{ t('quickBusiness.income', { quarter }) }}
      <template v-if="reserve !== null">
        · {{ t('quickBusiness.reserveBefore') }} <Money :amount="reserve" currency="rub" :decimals="0" /> {{ t('quickBusiness.reserveAfter') }}
      </template>
    </span>
  </p>
  <p
    v-else-if="business.on.value && business.withdrawal.value"
    class="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground"
    data-quick-business-note="withdrawal"
  >
    <ArrowLeftRight class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    {{ t('quickBusiness.withdrawal') }}
  </p>
</template>
