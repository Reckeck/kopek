<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useCryptoModule, useCryptoModuleSwitch } from '@/shared/lib/crypto-module'
import { SwitchRow } from '@/shared/ui/switch-row'

import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import RaiseDialog from '../sheets/RaiseDialog.vue'

/**
 * «Модули» (owner, Q17; no board): «Крипта» works from protection level 3. Below it the row offers the raise (the
 * same wizard as «Защита»); at level 3 it is a switch — off hides the module's screens, its data stays. The explain
 * screen of a hidden crypto page leads here with `?raise=1`, which opens the wizard at once.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const crypto = useCryptoModule()
const toggle = useCryptoModuleSwitch()
const raiseOpen = ref(false)

watch(
  [() => route.query.raise, crypto.known],
  ([raise, known]) => {
    if (raise !== '1' || !known) return
    if (!crypto.reachable.value) raiseOpen.value = true
    const { raise: _dropped, ...rest } = route.query
    void router.replace({ query: rest })
  },
  { immediate: true },
)
</script>

<template>
  <SettingsCard :title="t('cryptoModule.settingsTitle')" data-tour="settings-modules" data-settings-modules>
    <template v-if="crypto.known.value">
      <div v-if="crypto.reachable.value" class="py-2">
        <SwitchRow
          id="settings-module-crypto"
          plain
          :model-value="crypto.on.value"
          :disabled="toggle.isPending.value"
          :label="t('cryptoModule.settingsRow')"
          :hint="t('cryptoModule.settingsSwitchHint')"
          label-class="text-base font-medium"
          data-settings-module-crypto
          @update:model-value="(on: boolean) => toggle.mutate(on)"
        />
      </div>
      <div v-else>
        <SettingsRow
          :label="t('cryptoModule.settingsRow')"
          :value="t('cryptoModule.settingsRaise')"
          data-settings-module-crypto
          @click="raiseOpen = true"
        />
        <p class="-mt-1.5 pb-3 text-xs text-muted-foreground">{{ t('cryptoModule.settingsLocked') }}</p>
      </div>
    </template>
    <RaiseDialog v-model:open="raiseOpen" />
  </SettingsCard>
</template>
