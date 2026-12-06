<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import SavingsShareField from './SavingsShareField.vue'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import type { RuleLine } from '../lib/pot-rule'
import PlanPotRule from './savings/PlanPotRule.vue'
import SavingsSheet from './savings/SavingsSheet.vue'

/**
 * «Отложить» of the plan: the share of the income put aside, then how that sum is split between the pots (the fund,
 * the goals, the pots without a target — budget rework W5b), and the row that opens «Копилки» to add or change one.
 */
const props = defineProps<{ error?: string; ruleError?: string }>()
const percent = defineModel<string>('percent', { required: true })
const rule = defineModel<RuleLine[]>('rule', { required: true })
const { t } = useI18n()
const potsOpen = ref(false)
</script>

<template>
  <div class="grid gap-3" data-plan-set-aside>
    <SavingsShareField v-model="percent" :error="props.error" />
    <FormField :label="t('pots.rule.title')" :hint="t('pots.rule.hint')" :error="props.ruleError">
      <PlanPotRule v-model="rule" />
    </FormField>
    <Button
      variant="ghost"
      class="h-auto w-full justify-between gap-3 px-0 py-2 text-left font-normal"
      data-plan-pots-open
      @click="potsOpen = true"
    >
      <span class="min-w-0">
        <span class="block text-base font-medium">{{ t('pots.title') }}</span>
        <span class="block text-xs text-muted-foreground">{{ t('pots.openHint') }}</span>
      </span>
      <span class="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">{{ t('budgetSheets.plan.open') }}<ChevronRight class="size-4" /></span>
    </Button>
    <SavingsSheet v-model:open="potsOpen" />
  </div>
</template>
