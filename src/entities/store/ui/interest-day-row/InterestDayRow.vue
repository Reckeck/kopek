<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { InfoRow } from '@/shared/ui/info-row'

import { interestDayChoice, interestDayNumber, interestDayOf, type InterestDayChoice } from '../../lib/interest-day'
import type { InterestDayRowProps } from './interest-day-row.types'

/**
 * «Проценты приходят» (owner Q110): the shared day-of-month grid plus «В день открытия» (a deposit) and «Последний день
 * месяца». The model is what the core keeps, `DepositTerms.interest_day` (`null` — the 1st).
 */
const props = withDefaults(defineProps<InterestDayRowProps>(), { id: 'deposit-interest-day', opening: false, disabled: false })
const value = defineModel<InterestDay | null>({ default: null })
const { t } = useI18n()

const choices = computed<InterestDayChoice[]>(() => (props.opening ? ['opening', 'last_day'] : ['last_day']))
const special = computed(() => interestDayChoice(value.value))
const day = computed({
  get: () => interestDayNumber(value.value),
  set: (picked: number | null) => (value.value = interestDayOf(picked)),
})
function pick(choice: InterestDayChoice, close: () => void) {
  value.value = choice
  close()
}
const text = computed(() => (special.value ? t(`interestDay.${special.value}`) : undefined))
</script>

<template>
  <InfoRow :label="t('interestDay.label')" :info="t('interestDay.info')" :for="props.id" data-interest-day>
    <DayOfMonthPicker :id="props.id" v-model="day" :title="t('interestDay.label')" :text="text">
      <template #extra="{ close }">
        <Button
          v-for="choice in choices"
          :key="choice"
          type="button"
          variant="ghost"
          class="justify-start px-3 font-normal aria-selected:bg-primary aria-selected:text-primary-foreground"
          :aria-selected="special === choice"
          :disabled="props.disabled"
          :data-interest-day-choice="choice"
          @click="pick(choice, close)"
        >
          {{ t(`interestDay.${choice}`) }}
        </Button>
      </template>
    </DayOfMonthPicker>
  </InfoRow>
</template>
