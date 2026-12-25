<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'

import { useIsPhone } from '@/shared/lib/phone'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useAutostart } from '../../model/use-autostart'
import QuickAddShortcutRow from '../parts/QuickAddShortcutRow.vue'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/** «Устройство» (board 1072636): the keys — the global «new operation» shortcut (a desktop only) and the search. */
const { t } = useI18n()
const autostart = useAutostart()
const phone = useIsPhone()
/** Developer tools: behind a build-time literal (vite.config.ts), so a production build has no such chunk. */
const DevToolsCard = __DEV_TOOLS__ ? defineAsyncComponent(() => import('../parts/DevToolsCard.vue')) : null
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
      <QuickAddShortcutRow v-if="!phone" />
      <SettingsRow fixed :label="t('settingsScreen.keySearch')" value="Ctrl K" />
    </SettingsCard>
    <!-- Developer tools: only in a development build. -->
    <component :is="DevToolsCard" v-if="DevToolsCard" />
  </div>
</template>
