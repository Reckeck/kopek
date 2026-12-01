<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSettingsStore } from '@/shared/store/settings'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useAutostart } from '../../model/use-autostart'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/** «Устройство» (board 1072636): the keys — the global «new operation» shortcut and the search. */
const { t } = useI18n()
const settings = useSettingsStore()
const autostart = useAutostart()
/** `Ctrl+Alt+N` as the board writes it: «Ctrl Alt N». */
const quickAdd = computed(() => settings.app?.quick_add_shortcut?.split('+').join(' ') || t('settingsScreen.keyOff'))
</script>

<template>
  <div class="grid gap-4 lg:gap-6">
    <SettingsCard v-if="autostart.available.value" :title="t('settingsScreen.startup')" data-tour="settings-autostart">
      <div class="py-2">
        <SwitchRow
          id="settings-autostart"
          plain
          :model-value="autostart.enabled.data.value ?? false"
          :disabled="autostart.enabled.isPending.value || autostart.change.isPending.value"
          :label="t('notices.autostart')"
          :hint="t('notices.autostartHint')"
          label-class="text-base font-medium"
          @update:model-value="(on: boolean) => autostart.change.mutate(on)"
        />
      </div>
    </SettingsCard>
    <SettingsCard :title="t('settingsScreen.keys')" data-tour="settings-device">
      <SettingsRow fixed :label="t('settingsScreen.keyQuickAdd')" :value="quickAdd" />
      <SettingsRow fixed :label="t('settingsScreen.keySearch')" value="Ctrl K" />
    </SettingsCard>
  </div>
</template>
