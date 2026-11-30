<script setup lang="ts">
import { EDIT_ROW, type QuickFormState } from '@/features/transaction-create'
import { PeriodChip } from '@/features/period-pick'

import { useQuickPeriodRule } from '../../model/use-quick-period-rule'

/** «За что» of the quick form (a chip by the date) or of «Изменить операцию» (`row`), filled by the category's rule. */
const props = defineProps<{ invalid?: boolean; row?: boolean }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { moneyDate } = useQuickPeriodRule(form)
</script>

<template>
  <PeriodChip
    v-model:period="form.period"
    v-model:own="form.periodOwn"
    :money-date="moneyDate"
    :invalid="props.invalid"
    :row="props.row"
    :row-class="EDIT_ROW"
  />
</template>
