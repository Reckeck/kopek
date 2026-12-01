<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Tag } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { QUICK_INCOME_KINDS, withIncomeKind } from '../../lib/quick-business'
import type { QuickFormState } from '../../lib/quick-form'
import { useQuickBusiness } from '../../model/use-quick-business'

/**
 * «Это доход от деятельности?» as chips on a business account's income (board «Quick add — business income»):
 * «Оплата от клиента», «Возврат», «Свой перевод», «Заём». None picked leaves it unsorted (the tax board asks later).
 */
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const business = useQuickBusiness(form)
const chip = (lit: boolean) => `h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4 ${lit ? '' : 'bg-card text-foreground'}`
</script>

<template>
  <div v-if="business.on.value && form.kind === 'topup' && business.accountBusiness.value" class="flex flex-wrap gap-2" data-quick-income-kinds>
    <Button
      v-for="kind in QUICK_INCOME_KINDS"
      :key="kind"
      type="button"
      :class="chip(form.tax?.income_kind === kind)"
      :variant="form.tax?.income_kind === kind ? 'default' : 'outline'"
      :aria-pressed="form.tax?.income_kind === kind"
      :data-quick-income-kind="kind"
      @click="form = withIncomeKind(form, kind)"
    >
      <Tag v-if="kind === 'activity'" aria-hidden="true" />{{ t(`quickBusiness.kind.${kind}`) }}
    </Button>
  </div>
</template>
