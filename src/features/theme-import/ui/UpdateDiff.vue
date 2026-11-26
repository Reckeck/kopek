<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { UpdateCheck } from '@/entities/custom-theme'
import { Alert } from '@/shared/ui/alert'

import ValidationList from './ValidationList.vue'

/** The summary of an on-demand update: tokens changed, new warnings, the contrast result. */
defineProps<{ check: UpdateCheck }>()

const { t } = useI18n()
</script>

<template>
  <div class="grid gap-3" data-theme-import-diff>
    <p class="text-sm text-muted-foreground">{{ t('themeImport.diffSource', { url: check.url }) }}</p>
    <p v-if="check.changedTokens.length === 0" class="text-sm">{{ t('themeImport.diffNone') }}</p>
    <div v-else class="grid gap-1 text-sm">
      <p class="font-medium">{{ t('themeImport.diffChanged', { count: check.changedTokens.length }) }}</p>
      <ul class="grid gap-1">
        <li v-for="change in check.changedTokens" :key="change.token" data-theme-import-change>
          {{ t('themeImport.diffToken', { token: change.token, before: change.before, after: change.after }) }}
        </li>
      </ul>
    </div>
    <Alert v-if="check.newWarnings.length" variant="warning" data-theme-import-new-warnings>
      <ul class="col-start-2 grid gap-1">
        <li v-for="(issue, index) in check.newWarnings" :key="index">{{ issue.message }}</li>
      </ul>
    </Alert>
    <ValidationList :validation="check.validation" />
  </div>
</template>
