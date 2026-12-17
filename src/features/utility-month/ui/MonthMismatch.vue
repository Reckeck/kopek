<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyPhrase } from '@/entities/currency'
import { Button } from '@/shared/ui/button'

import { type Mismatch, mismatchParts } from '../lib/meter-sum'

/** «Не сходится: оплачено 1 250 ฿, по формуле 1 206,50 ฿ (+43,50 ฿, +3,6 %)» with «Поправить формулу»; the fit link rides along in the slot. */
const props = defineProps<{ mismatch: Mismatch }>()
const emit = defineEmits<{ fix: [] }>()
const { t } = useI18n()
const parts = computed(() => mismatchParts(props.mismatch, t))
</script>

<template>
  <p class="flex flex-wrap items-center gap-x-2 text-sm text-warning tabular-nums" role="status" data-month-gap>
    <span data-month-mismatch><MoneyPhrase :parts="parts" /></span>
    <Button type="button" variant="link" class="h-auto p-0 text-sm" data-month-fix-formula @click="emit('fix')">{{ t('utilityMonth.fixFormula') }}</Button>
    <slot />
  </p>
</template>
