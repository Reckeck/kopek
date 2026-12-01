<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ThemeMode } from '@/shared/lib/theme/types'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

/** Asked when the file did not declare its mode and it was guessed from the background. */
const mode = defineModel<ThemeMode>({ required: true })

const { t } = useI18n()
const options = ['light', 'dark'] as const
</script>

<template>
  <div class="grid gap-1 text-sm" data-theme-import-mode>
    <p class="font-medium">{{ t('themeImport.modeAsk') }}</p>
    <p class="text-muted-foreground">{{ t('themeImport.modeHint') }}</p>
    <RadioGroup v-model="mode" class="flex gap-4" :aria-label="t('themeImport.modeAsk')">
      <Label v-for="option in options" :key="option" class="flex items-center gap-2 font-normal">
        <RadioGroupItem :value="option" :data-theme-import-mode-option="option" />
        {{ t(`themeImport.mode.${option}`) }}
      </Label>
    </RadioGroup>
  </div>
</template>
