<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { NetworkEditorDialog, useNetworkSettings } from '@/features/crypto-network-settings'

import { Skeleton } from '@/shared/ui/skeleton'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Сети и ноды» (Settings › «Источники данных»): a row per network with whose node answers (the preset or your own);
 * a row opens the editor of its RPC and Blockscout, with a test of each and «Вернуть по умолчанию».
 */
const { t } = useI18n()
const settings = useNetworkSettings()
const editing = ref<NetworkView | null>(null)
const open = ref(false)

function edit(network: NetworkView) {
  editing.value = network
  open.value = true
}
</script>

<template>
  <SettingsCard :title="t('cryptoTrack.network.listTitle')" data-settings-crypto-networks data-tour="crypto-networks">
    <Skeleton v-if="!settings.data.value" class="my-3 h-64" />
    <SettingsRow
      v-for="network in settings.data.value?.networks ?? []"
      :key="network.chain"
      :label="network.label"
      :value="network.rpc.custom || network.blockscout.custom ? t('cryptoTrack.network.own') : t('cryptoTrack.network.preset')"
      :data-network="network.chain"
      @click="edit(network)"
    />
    <p class="pb-3 pt-1 text-xs text-muted-foreground">{{ t('cryptoTrack.network.listHint') }}</p>
    <NetworkEditorDialog v-model:open="open" :network="editing" :editable="settings.data.value?.editable ?? false" />
  </SettingsCard>
</template>
