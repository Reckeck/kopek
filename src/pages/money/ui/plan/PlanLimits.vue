<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { BudgetList } from '@/widgets/budget-list'
import { notify } from '@/shared/lib/notify'
import { Card } from '@/shared/ui/card'

import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Лимиты на месяц» (board 439865): a row per limit, each opening its editor. «Как в прошлом месяце ›» copies last
 * month's limits; a limit has no month of its own (it holds until changed), so the month already has them: it says so.
 */
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="plan-limits">
    <BudgetCardHeader
      :title="t('budgetScreen.monthLimits')"
      :link="t('budgetScreen.copyLastMonth')"
      data-budget-copy
      @action="notify.info('budgetScreen.limitsCarry')"
    />
    <BudgetList editable />
  </Card>
</template>
