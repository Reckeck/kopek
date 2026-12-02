<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useCryptoModule, useCryptoModuleSwitch } from '@/shared/lib/crypto-module'
import { type ModuleName, useModule, useModuleSwitch } from '@/shared/lib/modules'
import { Badge } from '@/shared/ui/badge'
import { MODULE_ENTRIES, ModuleRow } from '@/shared/ui/module-row'

import { useModuleData } from '../../model/use-module-data'
import SettingsCard from '../parts/SettingsCard.vue'
import RaiseDialog from '../sheets/RaiseDialog.vue'

/**
 * «Модули» (spec app-levels D3): a row per module, one tap switches it, its data stays either way. «Крипто» works
 * from protection level 3: below it the switch offers the raise (the same wizard as «Защита»). The explain screen of a
 * hidden crypto page leads here with `?raise=1`, which opens the wizard at once.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const crypto = useCryptoModule()
const cryptoToggle = useCryptoModuleSwitch()
const business = { module: useModule('business'), toggle: useModuleSwitch('business') }
const property = { module: useModule('property'), toggle: useModuleSwitch('property') }
const hasData = useModuleData()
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

function switchCrypto(on: boolean) {
  if (crypto.reachable.value) cryptoToggle.mutate(on)
  else raiseOpen.value = true
}

const STATE = {
  crypto: { on: crypto.on, known: crypto.known, pending: cryptoToggle.isPending, set: switchCrypto },
  business: {
    on: business.module.on,
    known: business.module.known,
    pending: business.toggle.isPending,
    set: (on: boolean) => business.toggle.mutate(on),
  },
  property: {
    on: property.module.on,
    known: property.module.known,
    pending: property.toggle.isPending,
    set: (on: boolean) => property.toggle.mutate(on),
  },
}
const dataOf = (id: string): boolean => id !== 'crypto' && hasData[id as ModuleName].value
</script>

<template>
  <SettingsCard :title="t('levels.modules.title')" data-settings-modules data-tour="settings-modules">
    <div>
    <div class="flex flex-col divide-y divide-border">
      <ModuleRow
        v-for="entry in MODULE_ENTRIES"
        :id="`settings-module-${entry.id}`"
        :key="entry.id"
        :model-value="STATE[entry.id].on.value"
        :icon="entry.icon"
        :title="t(`levels.module.${entry.id}.title`)"
        :description="t(`levels.module.${entry.id}.hint`)"
        :disabled="!STATE[entry.id].known.value || STATE[entry.id].pending.value"
        :data-settings-module-row="entry.id"
        @update:model-value="STATE[entry.id].set"
      >
        <template #badge>
          <Badge v-if="dataOf(entry.id)" variant="outline" class="font-normal" data-module-has-data>{{ t('levels.hasData') }}</Badge>
        </template>
        <template #note>
          <p v-if="entry.id === 'crypto' && crypto.known.value && !crypto.reachable.value" class="text-xs text-muted-foreground">
            {{ t('cryptoModule.settingsLocked') }}
          </p>
        </template>
      </ModuleRow>
    </div>
    <p class="pt-1 pb-3 text-xs text-muted-foreground">{{ t('levels.modules.hint') }}</p>
    </div>
    <RaiseDialog v-model:open="raiseOpen" />
  </SettingsCard>
</template>
