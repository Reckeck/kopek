<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ValidationIssue, ValidationResult } from '@/shared/lib/theme/import/validate'
import { Alert } from '@/shared/ui/alert'

import PairList from './PairList.vue'

/** What validation found: errors and warnings with `line:col`, then the failing contrast pairs with ratios. */
const props = defineProps<{ validation: ValidationResult }>()

const { t } = useI18n()

/** The contrast step also reports each pair as an issue; the pair list below shows them with ratios instead. */
function isPairIssue(issue: ValidationIssue): boolean {
  return props.validation.contrast.some((pair) => issue.message.startsWith(`${pair.foreground} on ${pair.background} is `))
}

const errors = computed(() => props.validation.errors.filter((issue) => !isPairIssue(issue)))
const warnings = computed(() => props.validation.warnings.filter((issue) => !isPairIssue(issue)))
const blocking = computed(() => props.validation.errors.some(isPairIssue))

const where = (issue: ValidationIssue) => (issue.line > 0 ? `${issue.line}:${issue.col} ` : '')
</script>

<template>
  <div class="grid gap-2" data-theme-import-validation>
    <Alert v-if="errors.length" variant="destructive" data-theme-import-errors>
      <ul class="col-start-2 grid gap-1">
        <li v-for="(issue, index) in errors" :key="`e${index}`">{{ where(issue) }}{{ issue.message }}</li>
      </ul>
    </Alert>
    <Alert v-if="blocking" variant="destructive" data-theme-import-blocking>
      <div class="col-start-2 grid gap-1">
        <p>{{ t('themeImport.blocking') }}</p>
        <PairList :pairs="validation.contrast.filter((pair) => pair.foreground === '--foreground' && pair.background === '--background')" />
      </div>
    </Alert>
    <Alert v-if="warnings.length" variant="warning" data-theme-import-warnings>
      <ul class="col-start-2 grid gap-1">
        <li v-for="(issue, index) in warnings" :key="`w${index}`">{{ where(issue) }}{{ issue.message }}</li>
      </ul>
    </Alert>
    <Alert v-if="validation.contrast.length && !blocking" variant="warning" data-theme-import-contrast>
      <div class="col-start-2 grid gap-1">
        <p>{{ t('themeImport.contrastTitle') }}</p>
        <PairList :pairs="validation.contrast" />
      </div>
    </Alert>
    <Alert v-if="!errors.length && !blocking && !warnings.length && !validation.contrast.length" variant="success" data-theme-import-clean>
      <p class="col-start-2">{{ t('themeImport.clean') }}</p>
    </Alert>
  </div>
</template>
