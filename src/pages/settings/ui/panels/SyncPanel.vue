<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Info, Smartphone, TriangleAlert } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useQueryFlag } from '../../model/use-query-flag'
import { useSyncScreen } from '../../model/use-sync-screen'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import TransferCard from '../parts/TransferCard.vue'
import AddDeviceDialog from '../sheets/AddDeviceDialog.vue'
import RaiseDialog from '../sheets/RaiseDialog.vue'

/**
 * «Синхронизация» (boards 395987 phone, 1072295 desktop): the state in one line on top, the level-3 warning with
 * «Поднять», the devices with «Добавить ›», then background sync, where it works and the history.
 */
const { t } = useI18n()
const sync = useSyncScreen()
const addOpen = ref(false)
const raiseOpen = ref(false)
/** «Передать на другое устройство» of the profile's vault card (Q18) lands here with `?add=1`. */
useQueryFlag('add', () => (addOpen.value = true))
const enabled = computed({
  get: () => sync.enabled.value,
  set: (on: boolean) => sync.actions.settings.mutate({ enabled: on }),
})
</script>

<template>
  <div class="grid gap-4 md:gap-6" data-settings-sync>
    <p
      class="flex items-center gap-3 rounded-lg px-4 py-3 text-sm"
      :class="sync.enabled.value ? 'bg-success-soft' : 'bg-muted'"
      data-tour="settings-sync-state"
    >
      <Info class="size-4.5 shrink-0" :class="sync.enabled.value ? 'text-success' : 'text-muted-foreground'" />
      {{ sync.stateLine.value }}
    </p>
    <div v-if="sync.needsRaise.value" class="flex items-center gap-3 rounded-lg bg-warning-soft px-4 py-2 text-sm max-md:order-2">
      <TriangleAlert class="size-4.5 shrink-0 text-warning" />
      <span class="min-w-0 flex-1">{{ t('settingsScreen.sync.cryptoLevel') }}</span>
      <Button variant="ghost" size="sm" class="-mr-2 font-medium" @click="raiseOpen = true">{{ t('settingsScreen.sync.raise') }}</Button>
    </div>
    <SettingsCard :title="t('settingsScreen.sync.devices')" class="max-md:order-1" data-tour="settings-sync-devices">
      <template #action>
        <Button variant="ghost" size="sm" class="-mr-2 gap-1 text-sm font-normal" @click="addOpen = true">
          {{ t('settingsScreen.sync.add') }}
          <ChevronRight class="size-4" />
        </Button>
      </template>
      <ListRow v-for="device in sync.devices.value" :key="device.id" size="large" :icon="Smartphone" :title="device.name" :subtitle="device.hint" data-sync-device />
    </SettingsCard>
    <SettingsCard class="max-md:order-3">
      <div class="py-2">
        <SwitchRow
          id="settings-sync-background"
          v-model="enabled"
          plain
          :label="t('settingsScreen.sync.background')"
          :hint="t('settingsScreen.sync.backgroundHint')"
          label-class="text-base font-medium"
        />
      </div>
      <SettingsRow fixed :label="t('settingsScreen.sync.where')" :value="t('settingsScreen.sync.homeNetwork')" />
      <SettingsRow fixed muted :label="t('settingsScreen.sync.internet')" :value="t('settingsScreen.soon')" />
      <SettingsRow :label="t('settingsScreen.sync.history')" :value="sync.history.value" :to="{ name: 'settings', query: { section: 'sync-history' } }" />
    </SettingsCard>
    <TransferCard class="max-md:order-3" />
    <AddDeviceDialog v-model:open="addOpen" />
    <RaiseDialog v-model:open="raiseOpen" />
  </div>
</template>
