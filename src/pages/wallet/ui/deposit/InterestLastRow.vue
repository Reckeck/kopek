<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { interestGap } from '@/entities/store'
import { InterestCheckDialog } from '@/features/interest-check'
import { formatDayMonth } from '@/shared/lib/format'

import { useDepositReport } from '../../model/use-deposit'
import SettingsRow from '../settings/SettingsRow.vue'

/**
 * Q110 «Последние проценты» in «Условия»: the sum the app booked on its payout day and whether it was checked
 * («проверено» / «ждёт проверки ›», which asks the question again); a sum the bank paid differently hints at the rate.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const report = useDepositReport(toRef(() => props.store.id))
const last = computed(() => report.data.value?.last_interest ?? null)
const currency = computed(() => report.data.value?.currency ?? '')
const asking = ref(false)
const gap = computed(() => (last.value?.confirmed ? interestGap(last.value.booked, last.value.amount) : null))
</script>

<template>
  <template v-if="last">
    <SettingsRow :label="t('interestCheck.last')" :fixed="last.confirmed" data-interest-last @click="asking = true">
      <template #value>
        <Money :amount="last.amount" :currency="currency" />
        · {{ formatDayMonth(last.timestamp) }} ·
        <span :class="last.confirmed ? 'text-success' : 'text-warning'" :data-interest-status="last.confirmed ? 'checked' : 'waiting'">
          {{ last.confirmed ? t('interestCheck.checked') : t('interestCheck.waiting') }}
        </span>
      </template>
    </SettingsRow>
    <p v-if="gap" class="pb-2 text-xs text-muted-foreground" data-interest-gap>
      {{ t(gap < 0 ? 'interestCheck.gapLess' : 'interestCheck.gapMore', { pct: Math.abs(gap) }) }}
    </p>
    <InterestCheckDialog
      v-if="!last.confirmed"
      v-model:open="asking"
      :store-id="props.store.id"
      :name="props.store.name"
    />
  </template>
</template>
