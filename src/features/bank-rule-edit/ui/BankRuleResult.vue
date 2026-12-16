<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { bankItemDirection, maskLabel } from '@/entities/bank-op'
import { Money } from '@/entities/currency'

/** What the marks read now: the operation as it will come to the inbox, or the one thing that is missing. */
const props = defineProps<{ preview?: BankRulePreview; alarm: boolean }>()
const { t } = useI18n()
const operation = computed(() => props.preview?.operation)
const title = computed(() => {
  if (!operation.value) return t('bankRule.result.skips')
  return operation.value.merchant || t(`bankPush.kind.${operation.value.kind}`)
})
const line = computed(() => {
  const parts = [operation.value && t(`bankPush.kind.${operation.value.kind}`), maskLabel(operation.value?.mask)]
  return parts.filter(Boolean).join(' · ')
})
</script>

<template>
  <div class="grid min-h-24 content-start gap-1 rounded-md bg-muted px-4 py-3" aria-live="polite" data-bank-rule-result>
    <p class="text-sm text-muted-foreground">{{ t('bankRule.result.title') }}</p>
    <p
      v-if="props.preview?.problem"
      class="text-sm"
      :class="props.alarm ? 'text-destructive' : 'text-foreground'"
      :role="props.alarm ? 'alert' : undefined"
      :data-bank-rule-problem="props.preview.problem"
    >
      {{ t(`bankRule.problem.${props.preview.problem}`) }}
    </p>
    <template v-else-if="props.preview">
      <div class="flex items-baseline justify-between gap-3">
        <span class="min-w-0 truncate text-base font-medium">{{ title }}</span>
        <Money
          v-if="operation"
          class="shrink-0 text-base font-medium"
          :amount="operation.amount"
          :currency="operation.currency"
          :flow="bankItemDirection(operation.kind)"
        />
      </div>
      <p v-if="line" class="text-sm text-muted-foreground">{{ line }}</p>
      <p v-if="props.preview.fits > 1" class="text-sm text-muted-foreground" data-bank-rule-fits>
        {{ t('bankRule.result.fits', { count: props.preview.fits }) }}
      </p>
    </template>
  </div>
</template>
