<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import type { FormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import type { GoalField } from '../goal-edit.types'

/** What is saved for — a name and how much (board 529064: the sum in a bold box with its currency's mark). */
const props = defineProps<{ form: FormValidation<GoalField> }>()
const name = defineModel<string>('name', { required: true })
const target = defineModel<string>('target', { required: true })
const currency = defineModel<string>('currency', { required: true })

const { t } = useI18n()
</script>

<template>
  <div class="grid gap-4">
    <FormField for="goal-name" :label="t('goal.name')" required :error="props.form.error('name')">
      <Input id="goal-name" v-model="name" :placeholder="t('goal.namePlaceholder')" />
    </FormField>
    <FormField for="goal-target" :label="t('goal.howMuch')" required :error="props.form.error('target') ?? props.form.error('currency')">
      <!-- Board 529064: the target in a bold box, its currency's mark on the right opens the currency list. -->
      <AmountInput id="goal-target" v-model="target" size="box" placeholder="0">
        <template #suffix>
          <CurrencyPicker id="goal-currency" v-model="currency" label="">
            <template #trigger="{ open }">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                class="text-lg font-medium"
                :aria-label="t('goal.currency')"
                :aria-expanded="open"
                data-goal-currency
              >
                {{ currencySymbol(currency) }}
              </Button>
            </template>
          </CurrencyPicker>
        </template>
      </AmountInput>
    </FormField>
  </div>
</template>
