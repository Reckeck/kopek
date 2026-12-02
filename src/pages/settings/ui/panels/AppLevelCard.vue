<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useAppLevel, useAppLevelSwitch } from '@/shared/lib/app-level'
import { LevelCards } from '@/shared/ui/level-cards'

import SettingsCard from '../parts/SettingsCard.vue'

/** «Уровень» (spec app-levels D3): the two levels side by side; one tap applies it, the data does not change. */
const { t } = useI18n()
const appLevel = useAppLevel()
const toggle = useAppLevelSwitch()
</script>

<template>
  <SettingsCard :title="t('levels.title')" data-tour="settings-app-level" data-settings-level>
    <div class="grid gap-2 py-3">
      <LevelCards
        :model-value="appLevel.level.value"
        :disabled="!appLevel.known.value || toggle.isPending.value"
        @update:model-value="(level) => level && toggle.mutate(level)"
      />
      <p class="text-xs text-muted-foreground">{{ t('levels.hint') }}</p>
    </div>
  </SettingsCard>
</template>
