<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { MoneyInput } from '@/entities/currency'
import type { FormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import type { GoalField } from '../goal-edit.types'
import type { GoalPartField } from '../lib/goal-fields'

/**
 * What is saved for — a name and how much (board 529064: the sum in a bold box with its currency's mark). «+ валюта»
 * adds one more currency with a target of its own (budget rework W5: dollars and baht in one pot, each counted apart).
 */
const props = defineProps<{ form: FormValidation<GoalField> }>()
const name = defineModel<string>('name', { required: true })
const target = defineModel<string>('target', { required: true })
const currency = defineModel<string>('currency', { required: true })
const extras = defineModel<GoalPartField[]>('extras', { default: () => [] })

const { t } = useI18n()
const add = () => (extras.value = [...extras.value, { currency: '', target: '' }])
const remove = (index: number) => (extras.value = extras.value.filter((_part, at) => at !== index))
const change = (index: number, patch: Partial<GoalPartField>) =>
  (extras.value = extras.value.map((part, at) => (at === index ? { ...part, ...patch } : part)))
</script>

<template>
  <div class="grid gap-4">
    <FormField for="goal-name" :label="t('goal.name')" required :error="props.form.error('name')">
      <Input id="goal-name" v-model="name" :placeholder="t('goal.namePlaceholder')" />
    </FormField>
    <FormField for="goal-target" :label="t('goal.howMuch')" required :error="props.form.error('target') ?? props.form.error('currency')">
      <!-- Board 529064: the target in a bold box, its currency's mark on the right opens the currency list. -->
      <MoneyInput id="goal-target" v-model:amount="target" v-model:currency="currency" size="box" placeholder="0" :kinds="['fiat', 'crypto']" data-goal-currency />
    </FormField>
    <div class="grid gap-2" data-goal-parts>
      <FormField v-if="extras.length" for="goal-part-0" :label="t('pots.parts.more')" required :error="props.form.error('parts')">
        <div class="grid gap-2">
          <div v-for="(part, index) in extras" :key="index" class="flex items-center gap-2" data-goal-part>
            <MoneyInput
              :id="`goal-part-${index}`"
              class="min-w-0 flex-1"
              :amount="part.target"
              :currency="part.currency"
              placeholder="0"
              :kinds="['fiat', 'crypto']"
              @update:amount="change(index, { target: $event })"
              @update:currency="change(index, { currency: $event })"
            />
            <Button variant="ghost" size="icon" :aria-label="t('pots.parts.remove')" data-goal-part-remove @click="remove(index)">
              <X class="size-4" />
            </Button>
          </div>
        </div>
      </FormField>
      <Button variant="outline" size="sm" class="justify-self-start" data-goal-part-add @click="add">
        <Plus class="size-4" />{{ t('pots.parts.add') }}
      </Button>
      <p v-if="extras.length" class="text-xs text-muted-foreground">{{ t('pots.parts.hint') }}</p>
    </div>
  </div>
</template>
