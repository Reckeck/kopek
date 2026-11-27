<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Label } from '@/shared/ui/label'

import { FilterRow } from '../filter-row'

/** «Сумма» of the filter: «от 500 ₽», «до …» or both, edited as two amounts in a sheet (in the base currency). */
const props = defineProps<{ idPrefix: string }>()
const min = defineModel<string | null>('min', { required: true })
const max = defineModel<string | null>('max', { required: true })
const { t } = useI18n()
const open = ref(false)

const clean = (value: string | number) => String(value).trim() || null
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('filter.amount')" overlay="tx-filter-amount" width="sm:w-80" align="end" show-title>
    <template #trigger>
      <FilterRow :label="t('filter.amount')" data-filter-amount>
        <template v-if="min || max">
          <template v-if="min">{{ t('filter.amountMin') }} <Money :amount="min" :convert="false" /></template>
          <template v-if="min && max">{{ ' ' }}</template>
          <template v-if="max">{{ t('filter.amountMax') }} <Money :amount="max" :convert="false" /></template>
        </template>
        <template v-else>{{ t('filter.anyAmount') }}</template>
      </FilterRow>
    </template>
    <div class="grid grid-cols-2 gap-2 p-1">
      <div class="grid gap-1.5">
        <Label :for="`${props.idPrefix}-min`">{{ t('filter.amountMin') }}</Label>
        <AmountInput :id="`${props.idPrefix}-min`" :calculator="false" :model-value="min ?? ''" placeholder="0" @update:model-value="min = clean($event)" />
      </div>
      <div class="grid gap-1.5">
        <Label :for="`${props.idPrefix}-max`">{{ t('filter.amountMax') }}</Label>
        <AmountInput :id="`${props.idPrefix}-max`" :calculator="false" :model-value="max ?? ''" placeholder="…" @update:model-value="max = clean($event)" />
      </div>
    </div>
    <template #footer>
      <Button type="button" variant="outline" size="sm" :disabled="!min && !max" @click="(min = null), (max = null)">{{ t('period.reset') }}</Button>
      <Button type="button" size="sm" @click="open = false">{{ t('period.done') }}</Button>
    </template>
  </AdaptivePanel>
</template>
