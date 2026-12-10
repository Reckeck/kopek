<script setup lang="ts">
import { computed } from 'vue'

import { spansMonths } from '@/entities/operation-period'
import { EDIT_ROW, type QuickFormState, paidAmount } from '@/features/transaction-create'
import { PeriodChip } from '@/features/period-pick'
import { SpreadField } from '@/features/period-spread'

import { useQuickPeriodRule } from '../../model/use-quick-period-rule'
import { useQuickSpread } from '../../model/use-quick-spread'

/**
 * «За что» of the quick form (a chip by the date) or of «Изменить операцию» (`row`), filled by the category's rule; a
 * period over several months adds «Разнести по месяцам» (B6, B7). `asset` is what the amount is written in.
 */
const props = defineProps<{ invalid?: boolean; row?: boolean; asset?: AssetRef | null }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { moneyDate } = useQuickPeriodRule(form)
const { ident } = useQuickSpread(form, () => props.asset)
const period = computed(() => (spansMonths(form.value.period) ? form.value.period : null))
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
  <SpreadField
    v-if="period"
    v-model:spread="form.spread"
    :amount="paidAmount(form)"
    :currency="props.asset?.symbol ?? ''"
    :asset="ident"
    :period="period"
    :money-date="moneyDate"
    :row="props.row"
    :row-class="EDIT_ROW"
  />
</template>
